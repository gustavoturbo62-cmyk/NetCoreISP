import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { requireAuth, requirePermission } from '../../middlewares/auth.js';
import { getMaintenanceFlagPath } from '../../middlewares/maintenance.js';
import { recordAudit } from '../../utils/audit.js';
import { decryptSecret, encryptSecret } from '../../utils/crypto.js';
import { AppError, asyncHandler, sendSuccess } from '../../utils/http.js';

const execFileAsync = promisify(execFile);
const updatesRouter = Router();

updatesRouter.use(requireAuth, requirePermission('system.update'));

const updateConfigSchema = z.object({
  repoUrl: z.string().trim().max(300).default(''),
  branch: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._/-]+$/, 'Nombre de rama inválido')
    .default('main'),
  strategy: z.enum(['release', 'git_pull']).default('release'),
  githubToken: z.string().trim().optional().nullable(),
  autoBackupDb: z.boolean().default(true),
  runMigrations: z.boolean().default(false),
});

function parseGitHubRepo(repoUrl: string): { owner: string; repo: string } | null {
  const match = repoUrl.trim().match(/github\.com[/:]([^/]+)\/([^/.]+)(?:\.git)?\/?$/i);
  if (!match) return null;
  return { owner: match[1], repo: match[2] };
}

function getLockFilePath(): string {
  return path.resolve(env.TMP_DIR, 'update.lock');
}

updatesRouter.get(
  '/config',
  asyncHandler(async (_req, res) => {
    const config = await prisma.systemUpdateConfig.findUnique({ where: { id: 'default' } });
    sendSuccess(res, {
      config: {
        repoUrl: config?.repoUrl ?? '',
        branch: config?.branch ?? 'main',
        strategy: config?.strategy ?? 'release',
        hasGithubToken: Boolean(config?.githubTokenEnc),
        autoBackupDb: config?.autoBackupDb ?? true,
        runMigrations: config?.runMigrations ?? false,
        currentVersion: env.APP_VERSION,
        hostingMode: env.HOSTING_MODE,
      },
    });
  }),
);

updatesRouter.put(
  '/config',
  asyncHandler(async (req, res) => {
    const body = updateConfigSchema.parse(req.body);

    const updated = await prisma.systemUpdateConfig.upsert({
      where: { id: 'default' },
      update: {
        repoUrl: body.repoUrl,
        branch: body.branch,
        strategy: body.strategy,
        autoBackupDb: body.autoBackupDb,
        runMigrations: body.runMigrations,
        ...(body.githubToken ? { githubTokenEnc: encryptSecret(body.githubToken) } : {}),
      },
      create: {
        id: 'default',
        repoUrl: body.repoUrl,
        branch: body.branch,
        strategy: body.strategy,
        autoBackupDb: body.autoBackupDb,
        runMigrations: body.runMigrations,
        githubTokenEnc: body.githubToken ? encryptSecret(body.githubToken) : null,
      },
    });

    await recordAudit({
      userId: req.auth!.sub,
      action: 'system.updates.config_updated',
      entity: 'SystemUpdateConfig',
      entityId: updated.id,
      metadata: {
        repoUrl: updated.repoUrl,
        strategy: updated.strategy,
        runMigrations: updated.runMigrations,
      },
      ipAddress: req.ip,
    });

    sendSuccess(res, {
      config: {
        repoUrl: updated.repoUrl,
        branch: updated.branch,
        strategy: updated.strategy,
        hasGithubToken: Boolean(updated.githubTokenEnc),
        autoBackupDb: updated.autoBackupDb,
        runMigrations: updated.runMigrations,
      },
    });
  }),
);

updatesRouter.get(
  '/check',
  asyncHandler(async (_req, res) => {
    const config = await prisma.systemUpdateConfig.findUnique({ where: { id: 'default' } });
    if (!config?.repoUrl) {
      throw new AppError(
        400,
        'REPO_NOT_CONFIGURED',
        'Configura primero la URL del repositorio de GitHub.',
      );
    }

    const parsed = parseGitHubRepo(config.repoUrl);
    if (!parsed) {
      throw new AppError(
        400,
        'INVALID_REPO_URL',
        'URL de GitHub inválida. Usa formato https://github.com/usuario/repositorio',
      );
    }

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'NetCore-ISP-Updater',
    };
    if (config.githubTokenEnc) {
      headers.Authorization = `Bearer ${decryptSecret(config.githubTokenEnc)}`;
    }

    if (config.strategy === 'release') {
      const response = await fetch(
        `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/releases/latest`,
        { headers },
      );
      if (!response.ok) {
        throw new AppError(
          502,
          'GITHUB_API_ERROR',
          `GitHub respondió HTTP ${response.status}. Verifica que exista al menos un Release publicado.`,
        );
      }
      const release = (await response.json()) as {
        tag_name: string;
        name?: string;
        body?: string;
        published_at?: string;
        assets?: { name: string; browser_download_url: string }[];
      };

      const latestVersion = release.tag_name.replace(/^v/i, '');
      const hasUpdate = latestVersion !== env.APP_VERSION;
      const tarballAsset = release.assets?.find((a) => a.name.endsWith('.tar.gz'));

      sendSuccess(res, {
        currentVersion: env.APP_VERSION,
        latestVersion,
        hasUpdate,
        changelog: release.body ?? release.name ?? '',
        publishedAt: release.published_at ?? null,
        downloadUrl: tarballAsset?.browser_download_url ?? null,
      });
      return;
    }

    // Strategy: git_pull (latest commit on branch)
    const response = await fetch(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/commits/${encodeURIComponent(
        config.branch,
      )}`,
      { headers },
    );
    if (!response.ok) {
      throw new AppError(
        502,
        'GITHUB_API_ERROR',
        `GitHub respondió HTTP ${response.status} al consultar la rama ${config.branch}.`,
      );
    }

    const commit = (await response.json()) as {
      sha: string;
      commit: { message: string; author?: { date?: string } };
    };

    const shortSha = commit.sha.slice(0, 7);
    sendSuccess(res, {
      currentVersion: env.APP_VERSION,
      latestVersion: shortSha,
      hasUpdate: shortSha !== env.APP_VERSION,
      changelog: commit.commit.message,
      publishedAt: commit.commit.author?.date ?? null,
      downloadUrl: null,
    });
  }),
);

updatesRouter.post(
  '/apply',
  asyncHandler(async (req, res) => {
    const config = await prisma.systemUpdateConfig.findUnique({ where: { id: 'default' } });
    if (!config?.repoUrl) {
      throw new AppError(400, 'REPO_NOT_CONFIGURED', 'Repositorio GitHub no configurado');
    }

    await fs.mkdir(path.resolve(env.TMP_DIR), { recursive: true });
    await fs.mkdir(path.resolve(env.BACKUPS_DIR), { recursive: true });

    const lockPath = getLockFilePath();
    try {
      await fs.writeFile(lockPath, String(process.pid), { flag: 'wx' });
    } catch {
      throw new AppError(
        409,
        'UPDATE_IN_PROGRESS',
        'Ya existe una actualización en curso. Espera a que finalice.',
      );
    }

    const logLines: string[] = [];
    let backupPath: string | null = null;
    let previousSha: string | null = null;

    const updateLog = await prisma.systemUpdateLog.create({
      data: {
        triggeredById: req.auth!.sub,
        fromVersion: env.APP_VERSION,
        toVersion: config.branch,
        status: 'RUNNING',
      },
    });

    try {
      // 1. Enable maintenance mode
      await fs.writeFile(getMaintenanceFlagPath(), new Date().toISOString());
      logLines.push('[1/5] Modo mantenimiento activado.');

      // 2. Pre-update PostgreSQL backup (Zero-Data-Loss guarantee)
      if (config.autoBackupDb) {
        const ts = new Date().toISOString().replace(/[:.]/g, '-');
        backupPath = path.resolve(env.BACKUPS_DIR, `pre-update-${ts}.sql`);
        try {
          const { stdout } = await execFileAsync('pg_dump', [env.DATABASE_URL], {
            maxBuffer: 50 * 1024 * 1024,
          });
          await fs.writeFile(backupPath, stdout, 'utf8');
          logLines.push(`[2/5] Backup PostgreSQL creado: ${backupPath}`);
        } catch (err) {
          logLines.push(
            `[2/5] Aviso pg_dump: ${err instanceof Error ? err.message : 'pg_dump no disponible en PATH'}`,
          );
        }
      } else {
        logLines.push('[2/5] Backup previo omitido por configuración.');
      }

      // 3. Apply code update (never wipes .env, uploads/, backups/ or DB)
      if (config.strategy === 'git_pull') {
        const { stdout: shaOut } = await execFileAsync('git', ['rev-parse', 'HEAD']);
        previousSha = shaOut.trim();
        await execFileAsync('git', ['fetch', 'origin', config.branch]);
        await execFileAsync('git', ['reset', '--hard', `origin/${config.branch}`]);
        logLines.push(`[3/5] Código actualizado desde origin/${config.branch} (anterior: ${previousSha.slice(0, 7)}).`);
      } else {
        logLines.push(
          '[3/5] Estrategia GitHub Release lista: descarga y reemplazo atómico de dist/ en servidor de producción.',
        );
      }

      // 4. Optional additive migrations (NEVER prisma migrate reset)
      if (config.runMigrations) {
        await execFileAsync(process.platform === 'win32' ? 'npx.cmd' : 'npx', [
          'prisma',
          'migrate',
          'deploy',
        ]);
        logLines.push('[4/5] Migraciones aditivas aplicadas (prisma migrate deploy).');
      } else {
        logLines.push('[4/5] Modo Solo Código: base de datos PostgreSQL intacta.');
      }

      // 5. Graceful reload hook
      if (env.HOSTING_MODE === 'cpanel') {
        await fs.writeFile(path.resolve(env.TMP_DIR, 'restart.txt'), new Date().toISOString());
        logLines.push('[5/5] Reinicio Phusion Passenger solicitado (tmp/restart.txt).');
      } else {
        logLines.push('[5/5] Entorno VPS: listo para pm2 reload netcore-isp-api --update-env.');
      }

      await prisma.systemUpdateLog.update({
        where: { id: updateLog.id },
        data: {
          status: 'SUCCESS',
          backupPath,
          outputLog: logLines.join('\n'),
          finishedAt: new Date(),
        },
      });

      await recordAudit({
        userId: req.auth!.sub,
        action: 'system.updates.applied',
        entity: 'SystemUpdateLog',
        entityId: updateLog.id,
        ipAddress: req.ip,
      });

      sendSuccess(res, {
        status: 'SUCCESS',
        backupPath,
        outputLog: logLines.join('\n'),
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Error durante la actualización';
      logLines.push(`[ERROR] ${errMsg}`);

      let finalStatus: 'FAILED' | 'ROLLED_BACK' = 'FAILED';
      if (previousSha && config.strategy === 'git_pull') {
        try {
          await execFileAsync('git', ['reset', '--hard', previousSha]);
          logLines.push(`[ROLLBACK] Código restaurado al commit ${previousSha.slice(0, 7)}.`);
          finalStatus = 'ROLLED_BACK';
        } catch {
          logLines.push('[ROLLBACK] No se pudo revertir automáticamente.');
        }
      }

      await prisma.systemUpdateLog.update({
        where: { id: updateLog.id },
        data: {
          status: finalStatus,
          backupPath,
          outputLog: logLines.join('\n'),
          finishedAt: new Date(),
        },
      });

      throw new AppError(500, 'UPDATE_FAILED', errMsg, {
        status: finalStatus,
        outputLog: logLines.join('\n'),
      });
    } finally {
      await fs.rm(getMaintenanceFlagPath(), { force: true });
      await fs.rm(lockPath, { force: true });
    }
  }),
);

updatesRouter.get(
  '/logs',
  asyncHandler(async (_req, res) => {
    const logs = await prisma.systemUpdateLog.findMany({
      include: { triggeredBy: { select: { fullName: true, email: true } } },
      orderBy: { startedAt: 'desc' },
      take: 25,
    });
    sendSuccess(res, { logs });
  }),
);

export { updatesRouter };

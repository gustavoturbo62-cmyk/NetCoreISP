# Guía de Despliegue Dual — NetCore ISP (VPS y cPanel)

Enrutamiento garantizado en ambos entornos:
- `https://tudominio.com/` → Frontend Público y Portal del Cliente (`apps/web`)
- `https://tudominio.com/admin` → Panel Administrativo ISP (`apps/admin`)
- `https://tudominio.com/admin/api/*` → Backend Node.js + Prisma (`apps/api`)

---

## Opción A — Despliegue en VPS (Ubuntu + Nginx + PM2 + SSL)

1. Clona el repositorio y configura `.env` con secretos reales (`DATABASE_URL`, `JWT_*`, `APP_ENCRYPTION_KEY`, `CORS_ORIGIN=https://tudominio.com`, `HOSTING_MODE=vps`).
2. Instala, genera Prisma, aplica migraciones seguras y compila:
   ```bash
   npm ci
   npm run db:generate
   npm run db:deploy
   npm run db:seed
   npm run build
   ```
3. Copia los estáticos compilados:
   ```bash
   sudo mkdir -p /var/www/netcore-isp/web /var/www/netcore-isp/admin
   sudo cp -r apps/web/dist/* /var/www/netcore-isp/web/
   sudo cp -r apps/admin/dist/* /var/www/netcore-isp/admin/
   ```
4. Arranca el backend en cluster con PM2:
   ```bash
   pm2 start ecosystem.config.cjs
   pm2 save
   ```
5. Configura Nginx usando `deploy/nginx/netcore-isp.conf`, habilita HTTPS con Certbot:
   ```bash
   sudo certbot --nginx -d tudominio.com -d www.tudominio.com
   ```
6. Abre `https://tudominio.com/admin/setup` para crear tu primer `SUPERADMIN`.

---

## Opción B — Despliegue en cPanel (Node.js App Selector + PostgreSQL)

1. Crea la base de datos y usuario en **PostgreSQL Databases** y construye `DATABASE_URL`.
2. En **Setup Node.js App (Phusion Passenger)**:
   - **Application root**: `/home/<usuario>/netcore-api`
   - **Application URL**: `tudominio.com/admin/api`
   - **Startup file**: `dist/server.js`
   - **Variables de entorno**: `NODE_ENV=production`, `HOSTING_MODE=cpanel`, `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `APP_ENCRYPTION_KEY`, `CORS_ORIGIN=https://tudominio.com`, `UPLOADS_DIR=/home/<usuario>/netcore-uploads`, `BACKUPS_DIR=/home/<usuario>/netcore-backups`.
3. Sube `apps/web/dist/*` a `public_html/` y copia `deploy/cpanel/public_html.htaccess` como `public_html/.htaccess`.
4. Sube `apps/admin/dist/*` a `public_html/admin/` y copia `deploy/cpanel/admin.htaccess` como `public_html/admin/.htaccess`.
5. Reinicia la app Node.js en cPanel y abre `https://tudominio.com/admin/setup`.

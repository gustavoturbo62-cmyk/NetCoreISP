import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';

const app = createApp();

app.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, env: env.NODE_ENV, hostingMode: env.HOSTING_MODE },
    `NetCore ISP API escuchando en http://localhost:${env.PORT}/admin/api/health`,
  );
});

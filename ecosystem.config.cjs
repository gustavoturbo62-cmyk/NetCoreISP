module.exports = {
  apps: [
    {
      name: 'netcore-isp-api',
      script: './apps/api/dist/server.js',
      instances: 'max',
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
        HOSTING_MODE: 'vps',
      },
    },
  ],
};

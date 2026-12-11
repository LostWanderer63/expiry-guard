// keep 1 instance, alert cron runs in-process (2 = double emails)
module.exports = {
  apps: [
    {
      name: 'expiryguard',
      script: 'server.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '300M',
      env: { NODE_ENV: 'production' },
    },
  ],
};

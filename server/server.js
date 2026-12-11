require('dotenv').config({ quiet: true, path: require('path').join(__dirname, '.env') });

if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'change_me') {
  console.error('Set JWT_SECRET in server/.env to a long random string before starting the server.');
  process.exit(1);
}

const app = require('./app');
const { sequelize } = require('./models');
const { ensureDatabase } = require('./util/database');
const { runMigrations } = require('./util/migrate');
const { startAlertScheduler, refreshAllNotifications } = require('./services/alerts');

const PORT = Number(process.env.PORT) || 5050;

async function start() {
  await ensureDatabase();
  await sequelize.authenticate();
  await runMigrations();
  app.listen(PORT, () => console.log(`ExpiryGuard API listening on http://localhost:${PORT}`));
  startAlertScheduler();
  refreshAllNotifications().catch((err) => console.error('[alerts] notifications:', err.message));
}

start().catch((err) => {
  console.error('Could not start the server:', err.message);
  process.exit(1);
});

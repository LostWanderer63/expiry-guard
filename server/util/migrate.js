const path = require('path');
const { Umzug, SequelizeStorage } = require('umzug');
const sequelize = require('./database');

const folder = path.join(__dirname, '..', 'migrations').replace(/\\/g, '/');

// one line per migration instead of umzug's full objects
const logger = {
  info: (e) => {
    if (e.event === 'migrated' || e.event === 'reverted') console.log(`[migrate] ${e.event} ${e.name}`);
  },
  warn: console.warn,
  error: console.error,
  debug: () => {},
};

const umzug = new Umzug({
  migrations: { glob: `${folder}/*.js` },
  context: sequelize.getQueryInterface(),
  storage: new SequelizeStorage({ sequelize }),
  logger: process.env.NODE_ENV === 'test' ? undefined : logger,
});

// applies any migrations that haven't run yet
async function runMigrations() {
  await umzug.up();
}

module.exports = { umzug, runMigrations };

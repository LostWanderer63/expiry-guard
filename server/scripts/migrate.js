// npm run migrate        apply new migrations
// npm run migrate:undo   roll back the last one
require('dotenv').config({ quiet: true, path: require('path').join(__dirname, '..', '.env') });

const { ensureDatabase } = require('../util/database');
const sequelize = require('../util/database');
const { umzug } = require('../util/migrate');

async function main() {
  await ensureDatabase();
  if (process.argv[2] === 'down') await umzug.down();
  else await umzug.up();
}

main()
  .catch((err) => {
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());

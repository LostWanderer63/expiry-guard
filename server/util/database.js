const fs = require('fs');
const { Sequelize } = require('sequelize');
const mysql = require('mysql2/promise');

const config = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'expiryguard',
};

// MySQL 8's default login needs a secure connection. Use the socket file when
// MySQL runs on the same machine, or TLS with a CA file (e.g. for RDS)
const connection = {};
if (process.env.DB_SOCKET) connection.socketPath = process.env.DB_SOCKET;
if (process.env.DB_SSL_CA) connection.ssl = { ca: fs.readFileSync(process.env.DB_SSL_CA, 'utf8') };

// tests use sqlite (DB_DIALECT=sqlite), the app uses mysql
const useSqlite = process.env.DB_DIALECT === 'sqlite';

let sequelize;
if (useSqlite) {
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: process.env.DB_STORAGE || ':memory:',
    logging: false,
  });
} else {
  sequelize = new Sequelize(config.database, config.user, config.password, {
    host: config.host,
    port: config.port,
    dialect: 'mysql',
    dialectOptions: connection,
    logging: false,
  });
}

// sequelize can't create the db. on RDS this may fail, fine if it already exists
async function ensureDatabase() {
  if (useSqlite) return;
  if (!/^\w+$/.test(config.database)) {
    throw new Error(`DB_NAME "${config.database}" should only contain letters, numbers and underscores`);
  }
  let conn;
  try {
    conn = await mysql.createConnection({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      ...connection,
    });
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${config.database}\``);
  } catch (err) {
    console.warn(`Could not create database "${config.database}": ${err.message}`);
  } finally {
    if (conn) await conn.end();
  }
}

module.exports = sequelize;
module.exports.ensureDatabase = ensureDatabase;

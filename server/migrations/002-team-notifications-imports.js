const { DataTypes } = require('sequelize');
const { id, timestamps, foreignKey } = require('./helpers/columns');

async function up({ context: queryInterface }) {
  // password reset
  await queryInterface.addColumn('users', 'tokenVersion', {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  });
  await queryInterface.addColumn('users', 'resetTokenHash', { type: DataTypes.STRING(64) });
  await queryInterface.addColumn('users', 'resetTokenExpires', { type: DataTypes.DATE });

  // staff logins
  await queryInterface.createTable('store_members', {
    id,
    role: { type: DataTypes.ENUM('owner', 'manager', 'staff'), allowNull: false, defaultValue: 'staff' },
    ...timestamps,
    storeId: foreignKey('stores'),
    userId: foreignKey('users'),
  });
  await queryInterface.addIndex('store_members', ['storeId', 'userId'], { unique: true });

  // every existing store owner becomes the owner member of their store
  await queryInterface.sequelize.query(
    `INSERT INTO store_members (role, storeId, userId, createdAt, updatedAt)
     SELECT 'owner', id, userId, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM stores`
  );

  await queryInterface.createTable('invites', {
    id,
    email: { type: DataTypes.STRING(160), allowNull: false },
    role: { type: DataTypes.ENUM('manager', 'staff'), allowNull: false, defaultValue: 'staff' },
    tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    ...timestamps,
    storeId: foreignKey('stores'),
  });

  // who recorded each sale or write-off, and the sales CSV row it came from
  await queryInterface.addColumn('stock_actions', 'userId', foreignKey('users', { allowNull: true, onDelete: 'SET NULL' }));
  await queryInterface.addColumn('stock_actions', 'importRef', { type: DataTypes.STRING(64) });
  await queryInterface.addIndex('stock_actions', ['storeId', 'importRef']);

  // in-app notifications
  await queryInterface.createTable('notifications', {
    id,
    kind: { type: DataTypes.ENUM('expiring', 'expired'), allowNull: false },
    message: { type: DataTypes.STRING(255), allowNull: false },
    readAt: { type: DataTypes.DATE },
    ...timestamps,
    userId: foreignKey('users'),
    storeId: foreignKey('stores'),
    batchId: foreignKey('batches'),
  });
  await queryInterface.addIndex('notifications', ['userId', 'batchId', 'kind'], { unique: true });
  await queryInterface.addIndex('notifications', ['userId', 'readAt']);
}

async function down({ context: queryInterface }) {
  await queryInterface.dropTable('notifications');
  await queryInterface.removeIndex('stock_actions', ['storeId', 'importRef']);
  await queryInterface.removeColumn('stock_actions', 'importRef');
  await queryInterface.removeColumn('stock_actions', 'userId');
  await queryInterface.dropTable('invites');
  await queryInterface.dropTable('store_members');
  await queryInterface.removeColumn('users', 'resetTokenExpires');
  await queryInterface.removeColumn('users', 'resetTokenHash');
  await queryInterface.removeColumn('users', 'tokenVersion');
}

module.exports = { up, down };

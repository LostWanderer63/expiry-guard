const { DataTypes } = require('sequelize');
const { id, timestamps, foreignKey } = require('./helpers/columns');

async function up({ context: queryInterface }) {
  await queryInterface.addColumn('stores', 'whatsappNumber', { type: DataTypes.STRING(20) });

  await queryInterface.createTable('push_subscriptions', {
    id,
    endpoint: { type: DataTypes.TEXT, allowNull: false },
    endpointHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    p256dh: { type: DataTypes.STRING(255), allowNull: false },
    auth: { type: DataTypes.STRING(255), allowNull: false },
    ...timestamps,
    userId: foreignKey('users'),
  });
}

async function down({ context: queryInterface }) {
  await queryInterface.dropTable('push_subscriptions');
  await queryInterface.removeColumn('stores', 'whatsappNumber');
}

module.exports = { up, down };

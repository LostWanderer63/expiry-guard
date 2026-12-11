const { DataTypes } = require('sequelize');
const { id, timestamps, foreignKey, money } = require('./helpers/columns');

async function up({ context: queryInterface }) {
  await queryInterface.createTable('users', {
    id,
    name: { type: DataTypes.STRING(100), allowNull: false },
    email: { type: DataTypes.STRING(160), allowNull: false, unique: true },
    passwordHash: { type: DataTypes.STRING, allowNull: false },
    ...timestamps,
  });

  await queryInterface.createTable('stores', {
    id,
    name: { type: DataTypes.STRING(120), allowNull: false },
    type: {
      type: DataTypes.ENUM('grocery', 'supermarket', 'pharmacy', 'other'),
      allowNull: false,
      defaultValue: 'grocery',
    },
    address: { type: DataTypes.STRING(255) },
    alertDays: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 7 },
    alertEmail: { type: DataTypes.STRING(160) },
    currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'INR' },
    ...timestamps,
    userId: foreignKey('users'),
  });

  await queryInterface.createTable('products', {
    id,
    name: { type: DataTypes.STRING(160), allowNull: false },
    category: { type: DataTypes.STRING(60) },
    barcode: { type: DataTypes.STRING(64) },
    costPrice: money,
    sellPrice: money,
    ...timestamps,
    deletedAt: { type: DataTypes.DATE },
    storeId: foreignKey('stores'),
  });
  await queryInterface.addIndex('products', ['storeId', 'name']);

  await queryInterface.createTable('batches', {
    id,
    batchNumber: { type: DataTypes.STRING(64), allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    initialQuantity: { type: DataTypes.INTEGER, allowNull: false },
    expiryDate: { type: DataTypes.DATEONLY, allowNull: false },
    receivedDate: { type: DataTypes.DATEONLY },
    ...timestamps,
    productId: foreignKey('products'),
  });
  await queryInterface.addIndex('batches', ['productId', 'batchNumber'], { unique: true });
  await queryInterface.addIndex('batches', ['expiryDate']);

  await queryInterface.createTable('stock_actions', {
    id,
    type: { type: DataTypes.ENUM('sold', 'returned', 'discounted', 'discarded'), allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    unitPrice: money,
    discountPercent: { type: DataTypes.INTEGER },
    lossAmount: { ...money, allowNull: false, defaultValue: 0 },
    note: { type: DataTypes.STRING(255) },
    ...timestamps,
    batchId: foreignKey('batches'),
    productId: foreignKey('products'),
    storeId: foreignKey('stores'),
  });
  await queryInterface.addIndex('stock_actions', ['storeId', 'createdAt']);
  await queryInterface.addIndex('stock_actions', ['productId']);
}

async function down({ context: queryInterface }) {
  await queryInterface.dropTable('stock_actions');
  await queryInterface.dropTable('batches');
  await queryInterface.dropTable('products');
  await queryInterface.dropTable('stores');
  await queryInterface.dropTable('users');
}

module.exports = { up, down };

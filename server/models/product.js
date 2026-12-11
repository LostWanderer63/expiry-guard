const { DataTypes } = require('sequelize');
const sequelize = require('../util/database');

// mysql2 returns DECIMAL as string
const money = (field) => ({
  type: DataTypes.DECIMAL(10, 2),
  validate: { min: 0 },
  get() {
    const value = this.getDataValue(field);
    return value === null || value === undefined ? null : Number(value);
  },
});

const Product = sequelize.define(
  'Product',
  {
    name: { type: DataTypes.STRING(160), allowNull: false },
    category: { type: DataTypes.STRING(60) },
    barcode: { type: DataTypes.STRING(64) },
    costPrice: money('costPrice'),
    sellPrice: money('sellPrice'),
  },
  {
    tableName: 'products',
    // soft delete so reports keep history
    paranoid: true,
    indexes: [{ fields: ['storeId', 'name'] }],
  }
);

Product.money = money;

module.exports = Product;

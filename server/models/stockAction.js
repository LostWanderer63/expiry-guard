const { DataTypes } = require('sequelize');
const sequelize = require('../util/database');
const { money } = require('./product');

// prices copied in so later price edits don't change history
const StockAction = sequelize.define(
  'StockAction',
  {
    type: {
      type: DataTypes.ENUM('sold', 'returned', 'discounted', 'discarded'),
      allowNull: false,
    },
    quantity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
    unitPrice: money('unitPrice'),
    discountPercent: { type: DataTypes.INTEGER, validate: { min: 0, max: 100 } },
    lossAmount: { ...money('lossAmount'), allowNull: false, defaultValue: 0 },
    note: { type: DataTypes.STRING(255) },
    // set for rows that came from a sales CSV, so the same file can't be imported twice
    importRef: { type: DataTypes.STRING(64) },
  },
  {
    tableName: 'stock_actions',
    indexes: [
      { fields: ['storeId', 'createdAt'] },
      { fields: ['productId'] },
      { fields: ['storeId', 'importRef'] },
    ],
  }
);

module.exports = StockAction;

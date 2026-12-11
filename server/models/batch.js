const { DataTypes } = require('sequelize');
const sequelize = require('../util/database');

const Batch = sequelize.define(
  'Batch',
  {
    batchNumber: { type: DataTypes.STRING(64), allowNull: false },
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 0 },
    },
    initialQuantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 0 },
    },
    expiryDate: { type: DataTypes.DATEONLY, allowNull: false },
    receivedDate: { type: DataTypes.DATEONLY },
  },
  {
    tableName: 'batches',
    indexes: [
      { unique: true, fields: ['productId', 'batchNumber'] },
      { fields: ['expiryDate'] },
    ],
  }
);

module.exports = Batch;

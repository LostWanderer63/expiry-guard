const { DataTypes } = require('sequelize');
const sequelize = require('../util/database');

const Store = sequelize.define(
  'Store',
  {
    name: { type: DataTypes.STRING(120), allowNull: false },
    type: {
      type: DataTypes.ENUM('grocery', 'supermarket', 'pharmacy', 'other'),
      allowNull: false,
      defaultValue: 'grocery',
    },
    address: { type: DataTypes.STRING(255) },
    // days left at which a batch counts as expiring soon
    alertDays: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 7,
      validate: { min: 1, max: 90 },
    },
    // null = owner email
    alertEmail: { type: DataTypes.STRING(160), validate: { isEmail: true } },
    // digits with the country code, e.g. 919876543210. null = no whatsapp alerts
    whatsappNumber: { type: DataTypes.STRING(20) },
    currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'INR' },
  },
  { tableName: 'stores' }
);

module.exports = Store;

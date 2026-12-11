const { DataTypes } = require('sequelize');
const sequelize = require('../util/database');

const Notification = sequelize.define(
  'Notification',
  {
    kind: { type: DataTypes.ENUM('expiring', 'expired'), allowNull: false },
    message: { type: DataTypes.STRING(255), allowNull: false },
    readAt: { type: DataTypes.DATE },
  },
  {
    tableName: 'notifications',
    indexes: [
      { unique: true, fields: ['userId', 'batchId', 'kind'] },
      { fields: ['userId', 'readAt'] },
    ],
  }
);

module.exports = Notification;

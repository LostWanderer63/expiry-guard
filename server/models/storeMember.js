const { DataTypes } = require('sequelize');
const sequelize = require('../util/database');

// who can use a store and what they're allowed to do there
//   owner    everything, including settings, team and deleting the store
//   manager  also edit products and batches, reports, imports
//   staff    add stock, record sales and write-offs
const StoreMember = sequelize.define(
  'StoreMember',
  {
    role: {
      type: DataTypes.ENUM('owner', 'manager', 'staff'),
      allowNull: false,
      defaultValue: 'staff',
    },
  },
  {
    tableName: 'store_members',
    indexes: [{ unique: true, fields: ['storeId', 'userId'] }],
  }
);

module.exports = StoreMember;

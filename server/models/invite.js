const { DataTypes } = require('sequelize');
const sequelize = require('../util/database');

const Invite = sequelize.define(
  'Invite',
  {
    email: { type: DataTypes.STRING(160), allowNull: false, validate: { isEmail: true } },
    role: { type: DataTypes.ENUM('manager', 'staff'), allowNull: false, defaultValue: 'staff' },
    // only the hash is stored, the token itself is in the link
    tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
  },
  { tableName: 'invites' }
);

module.exports = Invite;

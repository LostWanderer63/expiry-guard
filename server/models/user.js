const { DataTypes } = require('sequelize');
const sequelize = require('../util/database');

const User = sequelize.define(
  'User',
  {
    name: { type: DataTypes.STRING(100), allowNull: false },
    email: {
      type: DataTypes.STRING(160),
      allowNull: false,
      unique: true,
      validate: { isEmail: true },
    },
    passwordHash: { type: DataTypes.STRING, allowNull: false },
    // bumped on password reset so old login tokens stop working
    tokenVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    resetTokenHash: { type: DataTypes.STRING(64) },
    resetTokenExpires: { type: DataTypes.DATE },
  },
  { tableName: 'users' }
);

User.prototype.toPublic = function toPublic() {
  return { id: this.id, name: this.name, email: this.email };
};

module.exports = User;

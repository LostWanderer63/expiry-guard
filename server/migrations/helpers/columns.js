const { DataTypes } = require('sequelize');

const id = { type: DataTypes.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true };

const timestamps = {
  createdAt: { type: DataTypes.DATE, allowNull: false },
  updatedAt: { type: DataTypes.DATE, allowNull: false },
};

function foreignKey(table, { allowNull = false, onDelete = 'CASCADE' } = {}) {
  return {
    type: DataTypes.INTEGER,
    allowNull,
    references: { model: table, key: 'id' },
    onUpdate: 'CASCADE',
    onDelete,
  };
}

const money = { type: DataTypes.DECIMAL(10, 2) };

module.exports = { id, timestamps, foreignKey, money };

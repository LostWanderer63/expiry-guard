const { DataTypes } = require('sequelize');
const sequelize = require('../util/database');

// one row per browser or phone where someone turned on alerts.
// the endpoint and keys come from the browser's PushManager
const PushSubscription = sequelize.define(
  'PushSubscription',
  {
    // the endpoint is a URL from the push service and can be very long,
    // so it's TEXT and found by its sha256 instead
    endpoint: { type: DataTypes.TEXT, allowNull: false },
    endpointHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    p256dh: { type: DataTypes.STRING(255), allowNull: false },
    auth: { type: DataTypes.STRING(255), allowNull: false },
  },
  { tableName: 'push_subscriptions' }
);

module.exports = PushSubscription;

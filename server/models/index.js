const sequelize = require('../util/database');
const User = require('./user');
const Store = require('./store');
const StoreMember = require('./storeMember');
const Invite = require('./invite');
const Product = require('./product');
const Batch = require('./batch');
const StockAction = require('./stockAction');
const Notification = require('./notification');
const PushSubscription = require('./pushSubscription');

const cascade = { onDelete: 'CASCADE' };

User.hasMany(Store, { as: 'stores', foreignKey: { name: 'userId', allowNull: false }, ...cascade });
Store.belongsTo(User, { as: 'owner', foreignKey: 'userId' });

Store.hasMany(StoreMember, { as: 'members', foreignKey: { name: 'storeId', allowNull: false }, ...cascade });
StoreMember.belongsTo(Store, { as: 'store', foreignKey: 'storeId' });
User.hasMany(StoreMember, { as: 'memberships', foreignKey: { name: 'userId', allowNull: false }, ...cascade });
StoreMember.belongsTo(User, { as: 'user', foreignKey: 'userId' });

Store.hasMany(Invite, { as: 'invites', foreignKey: { name: 'storeId', allowNull: false }, ...cascade });
Invite.belongsTo(Store, { as: 'store', foreignKey: 'storeId' });

Store.hasMany(Product, { as: 'products', foreignKey: { name: 'storeId', allowNull: false }, ...cascade });
Product.belongsTo(Store, { as: 'store', foreignKey: 'storeId' });

Product.hasMany(Batch, { as: 'batches', foreignKey: { name: 'productId', allowNull: false }, ...cascade });
Batch.belongsTo(Product, { as: 'product', foreignKey: 'productId' });

Batch.hasMany(StockAction, { as: 'actions', foreignKey: { name: 'batchId', allowNull: false }, ...cascade });
StockAction.belongsTo(Batch, { as: 'batch', foreignKey: 'batchId' });

// ids duplicated on actions to keep report queries flat
Product.hasMany(StockAction, { as: 'actions', foreignKey: { name: 'productId', allowNull: false }, ...cascade });
StockAction.belongsTo(Product, { as: 'product', foreignKey: 'productId' });

Store.hasMany(StockAction, { as: 'actions', foreignKey: { name: 'storeId', allowNull: false }, ...cascade });
StockAction.belongsTo(Store, { as: 'store', foreignKey: 'storeId' });

// who recorded it. kept as null if that user is deleted
User.hasMany(StockAction, { as: 'actions', foreignKey: 'userId', onDelete: 'SET NULL' });
StockAction.belongsTo(User, { as: 'user', foreignKey: 'userId' });

User.hasMany(Notification, { as: 'notifications', foreignKey: { name: 'userId', allowNull: false }, ...cascade });
Notification.belongsTo(User, { as: 'user', foreignKey: 'userId' });
Store.hasMany(Notification, { as: 'notifications', foreignKey: { name: 'storeId', allowNull: false }, ...cascade });
Notification.belongsTo(Store, { as: 'store', foreignKey: 'storeId' });
Batch.hasMany(Notification, { as: 'notifications', foreignKey: { name: 'batchId', allowNull: false }, ...cascade });
Notification.belongsTo(Batch, { as: 'batch', foreignKey: 'batchId' });

User.hasMany(PushSubscription, { as: 'pushSubscriptions', foreignKey: { name: 'userId', allowNull: false }, ...cascade });
PushSubscription.belongsTo(User, { as: 'user', foreignKey: 'userId' });

module.exports = { sequelize, User, Store, StoreMember, Invite, Product, Batch, StockAction, Notification, PushSubscription };

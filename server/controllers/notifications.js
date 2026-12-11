const { Notification, Batch, Store } = require('../models');

async function list(req, res) {
  const notifications = await Notification.findAll({
    where: { userId: req.user.id },
    include: [
      { model: Batch, as: 'batch', attributes: ['productId'] },
      { model: Store, as: 'store', attributes: ['id', 'name'] },
    ],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: 50,
  });

  res.json({
    notifications: notifications.map((n) => ({
      id: n.id,
      kind: n.kind,
      message: n.message,
      createdAt: n.createdAt,
      read: Boolean(n.readAt),
      storeId: n.store.id,
      storeName: n.store.name,
      productId: n.batch.productId,
    })),
  });
}

async function unreadCount(req, res) {
  const unread = await Notification.count({ where: { userId: req.user.id, readAt: null } });
  res.json({ unread });
}

async function markRead(req, res) {
  await Notification.update(
    { readAt: new Date() },
    { where: { id: Number(req.params.id), userId: req.user.id, readAt: null } }
  );
  res.status(204).end();
}

async function markAllRead(req, res) {
  await Notification.update({ readAt: new Date() }, { where: { userId: req.user.id, readAt: null } });
  res.status(204).end();
}

module.exports = { list, unreadCount, markRead, markAllRead };

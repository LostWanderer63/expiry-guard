const { Op, fn, col } = require('sequelize');
const { Batch, Product, StockAction } = require('../models');
const { describeBatch, round2 } = require('../services/expiry');
const { toDateOnly } = require('../util/dates');

async function buildDashboard(store) {
  const today = toDateOnly();
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [batches, monthLoss] = await Promise.all([
    Batch.findAll({
      where: { quantity: { [Op.gt]: 0 } },
      include: [{ model: Product, as: 'product', where: { storeId: store.id } }],
      order: [['expiryDate', 'ASC']],
    }),
    StockAction.findOne({
      attributes: [[fn('COALESCE', fn('SUM', col('lossAmount')), 0), 'total']],
      where: { storeId: store.id, createdAt: { [Op.gte]: monthStart } },
      raw: true,
    }),
  ]);

  const counts = {
    expired: { batches: 0, units: 0, value: 0 },
    expiring: { batches: 0, units: 0, value: 0 },
    safe: { batches: 0, units: 0, value: 0 },
  };
  const attention = [];

  for (const batch of batches) {
    const row = describeBatch(batch, batch.product, store.alertDays, today);
    const bucket = counts[row.status];
    bucket.batches += 1;
    bucket.units += row.quantity;
    bucket.value = round2(bucket.value + row.value);
    if (row.status !== 'safe') attention.push(row);
  }

  return {
    alertDays: store.alertDays,
    currency: store.currency,
    counts,
    valueAtRisk: round2(counts.expired.value + counts.expiring.value),
    lossThisMonth: round2(Number(monthLoss?.total) || 0),
    attention,
  };
}

async function get(req, res) {
  res.json(await buildDashboard(req.store));
}

module.exports = { get, buildDashboard };

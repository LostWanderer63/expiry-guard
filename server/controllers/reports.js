const { Op } = require('sequelize');
const { Batch, Product, StockAction, User } = require('../models');
const { round2 } = require('../services/expiry');
const { toDateOnly, addDays, isValidDateOnly } = require('../util/dates');

function emptyTotals() {
  return { count: 0, units: 0, revenue: 0, loss: 0 };
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function csvCell(value) {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function get(req, res) {
  const store = req.store;
  const to = isValidDateOnly(req.query.to) ? req.query.to : toDateOnly();
  const from = isValidDateOnly(req.query.from) ? req.query.from : addDays(to, -89);

  const actions = await StockAction.findAll({
    where: {
      storeId: store.id,
      createdAt: {
        [Op.gte]: new Date(`${from}T00:00:00`),
        [Op.lt]: new Date(`${addDays(to, 1)}T00:00:00`),
      },
    },
    include: [
      { model: Product, as: 'product', paranoid: false, attributes: ['id', 'name', 'category'] },
      { model: Batch, as: 'batch', attributes: ['batchNumber', 'expiryDate'] },
      { model: User, as: 'user', attributes: ['name'] },
    ],
    order: [['createdAt', 'DESC']],
  });

  if (req.query.format === 'csv') {
    const header = ['Date', 'Product', 'Batch', 'Action', 'Quantity', 'Unit price', 'Discount %', 'Loss', 'Note', 'Recorded by'];
    const lines = actions.map((a) =>
      [
        a.createdAt.toISOString(),
        a.product.name,
        a.batch.batchNumber,
        a.type,
        a.quantity,
        a.unitPrice,
        a.discountPercent,
        a.lossAmount,
        a.note,
        a.user ? a.user.name : '',
      ]
        .map(csvCell)
        .join(',')
    );
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="expiryguard-${from}-to-${to}.csv"`);
    return res.send([header.join(','), ...lines].join('\n'));
  }

  const byType = { sold: emptyTotals(), discounted: emptyTotals(), returned: emptyTotals(), discarded: emptyTotals() };
  const byProduct = new Map();
  const byMonth = new Map();

  for (const a of actions) {
    const revenue = a.type === 'sold' || a.type === 'discounted' ? a.quantity * (a.unitPrice || 0) : 0;
    const t = byType[a.type];
    t.count += 1;
    t.units += a.quantity;
    t.revenue += revenue;
    t.loss += a.lossAmount;

    if (a.lossAmount > 0) {
      const p = byProduct.get(a.productId) || {
        productId: a.productId,
        productName: a.product.name,
        category: a.product.category,
        unitsDiscarded: 0,
        writeOff: 0,
        markdown: 0,
      };
      if (a.type === 'discarded') {
        p.unitsDiscarded += a.quantity;
        p.writeOff += a.lossAmount;
      } else {
        p.markdown += a.lossAmount;
      }
      byProduct.set(a.productId, p);
    }

    const key = monthKey(a.createdAt);
    const m = byMonth.get(key) || { month: key, revenue: 0, writeOff: 0, markdown: 0 };
    m.revenue += revenue;
    if (a.type === 'discarded') m.writeOff += a.lossAmount;
    if (a.type === 'discounted') m.markdown += a.lossAmount;
    byMonth.set(key, m);
  }

  for (const t of Object.values(byType)) {
    t.revenue = round2(t.revenue);
    t.loss = round2(t.loss);
  }

  const lossByProduct = [...byProduct.values()]
    .map((p) => ({ ...p, writeOff: round2(p.writeOff), markdown: round2(p.markdown), total: round2(p.writeOff + p.markdown) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 15);

  const months = [...byMonth.values()]
    .map((m) => ({ ...m, revenue: round2(m.revenue), writeOff: round2(m.writeOff), markdown: round2(m.markdown) }))
    .sort((a, b) => a.month.localeCompare(b.month));

  // expired but not written off yet
  const today = toDateOnly();
  const stillOnShelf = await Batch.findAll({
    where: { quantity: { [Op.gt]: 0 }, expiryDate: { [Op.lt]: today } },
    include: [{ model: Product, as: 'product', where: { storeId: store.id }, attributes: ['costPrice'] }],
  });
  const expiredOnShelf = stillOnShelf.reduce(
    (acc, b) => ({
      batches: acc.batches + 1,
      units: acc.units + b.quantity,
      value: round2(acc.value + b.quantity * (b.product.costPrice || 0)),
    }),
    { batches: 0, units: 0, value: 0 }
  );

  const unitsHandled = Object.values(byType).reduce((sum, t) => sum + t.units, 0);
  res.json({
    from,
    to,
    currency: store.currency,
    totals: {
      revenue: round2(byType.sold.revenue + byType.discounted.revenue),
      writeOff: byType.discarded.loss,
      markdown: byType.discounted.loss,
      loss: round2(byType.discarded.loss + byType.discounted.loss),
      wastePercent: unitsHandled ? Math.round((byType.discarded.units / unitsHandled) * 1000) / 10 : 0,
    },
    byType,
    lossByProduct,
    months,
    expiredOnShelf,
  });
}

module.exports = { get };

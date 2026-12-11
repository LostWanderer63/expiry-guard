const { Op } = require('sequelize');
const { sequelize, Product, Batch, StockAction, User } = require('../models');
const { describeBatch } = require('../services/expiry');
const { cleanProductInput, createBatch, addStock: addStockToStore } = require('../services/stock');
const { toDateOnly } = require('../util/dates');
const HttpError = require('../util/httpError');

function worstStatus(batches) {
  if (batches.length === 0) return 'out';
  if (batches.some((b) => b.status === 'expired')) return 'expired';
  if (batches.some((b) => b.status === 'expiring')) return 'expiring';
  return 'safe';
}

async function list(req, res) {
  const { q, status, barcode } = req.query;
  const where = { storeId: req.store.id };
  if (q) where.name = { [Op.like]: `%${String(q).replace(/[\\%_]/g, '\\$&')}%` };
  if (barcode) where.barcode = String(barcode).trim();

  const products = await Product.findAll({
    where,
    include: [{ model: Batch, as: 'batches', required: false, where: { quantity: { [Op.gt]: 0 } } }],
    order: [
      ['name', 'ASC'],
      [{ model: Batch, as: 'batches' }, 'expiryDate', 'ASC'],
    ],
  });

  const today = toDateOnly();
  let rows = products.map((p) => {
    const batches = p.batches.map((b) => describeBatch(b, p, req.store.alertDays, today));
    const next = batches[0];
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      barcode: p.barcode,
      costPrice: p.costPrice,
      sellPrice: p.sellPrice,
      stock: batches.reduce((sum, b) => sum + b.quantity, 0),
      batchCount: batches.length,
      nextExpiry: next ? next.expiryDate : null,
      daysLeft: next ? next.daysLeft : null,
      status: worstStatus(batches),
    };
  });

  if (status) rows = rows.filter((r) => r.status === status);
  res.json({ products: rows });
}

async function create(req, res) {
  const data = cleanProductInput(req.body);
  if (!data.name) throw new HttpError(400, 'Enter a product name.');
  const product = await Product.create({ ...data, storeId: req.store.id });
  res.status(201).json({ product });
}

async function get(req, res) {
  const { product, store } = req;
  const [batches, actions] = await Promise.all([
    Batch.findAll({ where: { productId: product.id }, order: [['expiryDate', 'ASC']] }),
    StockAction.findAll({
      where: { productId: product.id },
      include: [
        { model: Batch, as: 'batch', attributes: ['batchNumber'] },
        { model: User, as: 'user', attributes: ['name'] },
      ],
      order: [['createdAt', 'DESC']],
      limit: 50,
    }),
  ]);

  res.json({
    product,
    store: { id: store.id, alertDays: store.alertDays, currency: store.currency, role: req.role },
    batches: batches.map((b) => describeBatch(b, product, store.alertDays)),
    actions,
  });
}

async function update(req, res) {
  const data = cleanProductInput(req.body);
  if ('name' in data && !data.name) throw new HttpError(400, 'Enter a product name.');
  await req.product.update(data);
  res.json({ product: req.product });
}

async function remove(req, res) {
  await req.product.destroy();
  res.status(204).end();
}

async function addBatch(req, res) {
  const batch = await createBatch(req.product, req.body);
  res.status(201).json({ batch: describeBatch(batch, req.product, req.store.alertDays) });
}

// the Add stock screen: finds the product by barcode or name, creates it if it's new
async function addStock(req, res) {
  const result = await sequelize.transaction((transaction) =>
    addStockToStore(req.store, req.body.product || {}, req.body.batch || {}, transaction)
  );

  res.status(201).json({
    product: result.product,
    createdProduct: result.isNewProduct,
    batch: describeBatch(result.batch, result.product, req.store.alertDays),
  });
}

module.exports = { list, create, get, update, remove, addBatch, addStock };

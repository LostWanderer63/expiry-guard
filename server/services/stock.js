const { Op, fn, col, where } = require('sequelize');
const { Product, Batch, StockAction, Notification } = require('../models');
const { round2 } = require('./expiry');
const { toDateOnly, isValidDateOnly } = require('../util/dates');
const HttpError = require('../util/httpError');
const pick = require('../util/pick');

const PRODUCT_FIELDS = ['name', 'category', 'barcode', 'costPrice', 'sellPrice'];

function cleanProductInput(body) {
  const data = pick(body, PRODUCT_FIELDS);
  for (const key of ['name', 'category', 'barcode']) {
    if (typeof data[key] === 'string') data[key] = data[key].trim() || null;
  }
  for (const key of ['costPrice', 'sellPrice']) {
    if (data[key] === '' || data[key] === null) data[key] = null;
    else if (data[key] !== undefined) {
      const n = Number(data[key]);
      if (!Number.isFinite(n) || n < 0) throw new HttpError(400, 'Prices must be zero or more.');
      data[key] = n;
    }
  }
  return data;
}

function cleanBatchInput(input) {
  const batchNumber = String(input.batchNumber || '').trim();
  const quantity = Number(input.quantity);
  const expiryDate = input.expiryDate;
  const receivedDate = input.receivedDate || toDateOnly();

  if (!batchNumber) throw new HttpError(400, 'Enter the batch number from the pack.');
  if (!Number.isInteger(quantity) || quantity < 1) throw new HttpError(400, 'Quantity must be a whole number, 1 or more.');
  if (!isValidDateOnly(expiryDate)) throw new HttpError(400, 'Enter the expiry date.');
  if (!isValidDateOnly(receivedDate)) throw new HttpError(400, 'The received date is not a valid date.');

  return { batchNumber, quantity, initialQuantity: quantity, expiryDate, receivedDate };
}

async function checkBatchIsNew(product, batchNumber, transaction) {
  const existing = await Batch.findOne({ where: { productId: product.id, batchNumber }, transaction });
  if (existing) {
    throw new HttpError(409, `Batch ${batchNumber} of ${product.name} is already in stock. Edit that batch instead.`);
  }
}

// by id, then barcode, then name (ignoring case)
async function findProduct(storeId, { id, barcode, name }, transaction) {
  if (id) {
    return Product.findOne({ where: { id, storeId }, transaction });
  }
  if (barcode) {
    const product = await Product.findOne({ where: { storeId, barcode }, transaction });
    if (product) return product;
  }
  if (name) {
    return Product.findOne({
      where: { storeId, [Op.and]: [where(fn('LOWER', col('name')), name.toLowerCase())] },
      transaction,
    });
  }
  return null;
}

async function createBatch(product, input, transaction) {
  const batch = cleanBatchInput(input);
  await checkBatchIsNew(product, batch.batchNumber, transaction);
  return Batch.create({ ...batch, productId: product.id }, { transaction });
}

// used by the Add stock screen and the product CSV import: adds a batch to an
// existing product, or creates the product first if it's new
async function addStock(store, productInput, batchInput, transaction) {
  const data = cleanProductInput(productInput);
  const batch = cleanBatchInput(batchInput);
  if (!data.name && !data.barcode) throw new HttpError(400, 'Enter a product name.');

  let product = await findProduct(store.id, data, transaction);
  const isNewProduct = !product;

  if (product) {
    await checkBatchIsNew(product, batch.batchNumber, transaction);
    // keep the latest prices and details, but don't rename the product
    const changes = {};
    for (const [key, value] of Object.entries(data)) {
      if (key !== 'name' && value !== null && value !== undefined) changes[key] = value;
    }
    if (Object.keys(changes).length > 0) await product.update(changes, { transaction });
  } else {
    if (!data.name) throw new HttpError(400, `No product with barcode ${data.barcode} yet. Enter its name to add it.`);
    product = await Product.create({ ...data, storeId: store.id }, { transaction });
  }

  const created = await Batch.create({ ...batch, productId: product.id }, { transaction });
  return { product, batch: created, isNewProduct };
}

// unit price + loss per action:
//   sold        full price, no loss
//   discounted  sold below price; the markdown counts as a loss
//   returned    sent back to the supplier for credit, no loss
//   discarded   thrown away; the cost price is lost
function priceAndLoss(type, quantity, product, discountPercent) {
  const cost = product.costPrice || 0;
  const sell = product.sellPrice || 0;
  switch (type) {
    case 'sold':
      return { unitPrice: sell, lossAmount: 0 };
    case 'discounted': {
      const unitPrice = round2(sell * (1 - discountPercent / 100));
      return { unitPrice, lossAmount: round2(quantity * (sell - unitPrice)) };
    }
    case 'returned':
      return { unitPrice: cost, lossAmount: 0 };
    case 'discarded':
      return { unitPrice: 0, lossAmount: round2(quantity * cost) };
    default:
      throw new Error(`Unknown action ${type}`);
  }
}

// once a batch is empty its expiry notifications don't matter any more
async function clearNotificationsIfEmpty(batch, transaction) {
  if (batch.quantity > 0) return;
  await Notification.update({ readAt: new Date() }, { where: { batchId: batch.id, readAt: null }, transaction });
}

// sells from the batch that expires first, then the next one, and so on.
// batches already past their date are skipped: those should be discarded, not sold
async function sellOldestFirst(product, quantity, options) {
  const { transaction, userId = null, soldOn = toDateOnly(), importRef = null } = options;

  const batches = await Batch.findAll({
    where: { productId: product.id, quantity: { [Op.gt]: 0 }, expiryDate: { [Op.gte]: soldOn } },
    order: [['expiryDate', 'ASC'], ['id', 'ASC']],
    lock: transaction.LOCK.UPDATE,
    transaction,
  });

  const inStock = batches.reduce((sum, b) => sum + b.quantity, 0);
  if (inStock < quantity) {
    if (inStock === 0) throw new HttpError(400, `No ${product.name} in stock that's still in date.`);
    throw new HttpError(400, `Only ${inStock} ${product.name} in stock that's still in date.`);
  }

  // sales from a CSV keep the date from the file. noon so timezones can't move it to another day
  const createdAt = soldOn === toDateOnly() ? new Date() : new Date(`${soldOn}T12:00:00`);
  const taken = [];
  let left = quantity;

  for (const batch of batches) {
    if (left === 0) break;
    const qty = Math.min(left, batch.quantity);
    await StockAction.create(
      {
        type: 'sold',
        quantity: qty,
        ...priceAndLoss('sold', qty, product),
        batchId: batch.id,
        productId: product.id,
        storeId: product.storeId,
        userId,
        importRef,
        createdAt,
      },
      { transaction }
    );
    await batch.update({ quantity: batch.quantity - qty }, { transaction });
    await clearNotificationsIfEmpty(batch, transaction);
    taken.push({ batchId: batch.id, batchNumber: batch.batchNumber, quantity: qty });
    left -= qty;
  }

  return taken;
}

module.exports = {
  cleanProductInput,
  findProduct,
  createBatch,
  addStock,
  priceAndLoss,
  clearNotificationsIfEmpty,
  sellOldestFirst,
};

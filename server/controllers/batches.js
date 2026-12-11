const { sequelize, Batch, StockAction } = require('../models');
const { describeBatch } = require('../services/expiry');
const { priceAndLoss, clearNotificationsIfEmpty } = require('../services/stock');
const { isValidDateOnly } = require('../util/dates');
const HttpError = require('../util/httpError');

async function update(req, res) {
  const batch = req.batch;
  const changes = {};

  if (req.body.batchNumber !== undefined) {
    const batchNumber = String(req.body.batchNumber).trim();
    if (!batchNumber) throw new HttpError(400, 'Enter the batch number.');
    changes.batchNumber = batchNumber;
  }
  if (req.body.expiryDate !== undefined) {
    if (!isValidDateOnly(req.body.expiryDate)) throw new HttpError(400, 'Enter a valid expiry date.');
    changes.expiryDate = req.body.expiryDate;
  }
  if (req.body.quantity !== undefined) {
    // manual count fix only, sales/write-offs go through recordAction
    const quantity = Number(req.body.quantity);
    if (!Number.isInteger(quantity) || quantity < 0) throw new HttpError(400, 'Quantity must be a whole number, 0 or more.');
    changes.quantity = quantity;
    if (quantity > batch.initialQuantity) changes.initialQuantity = quantity;
  }

  await batch.update(changes);
  await clearNotificationsIfEmpty(batch);
  res.json({ batch: describeBatch(batch, req.product, req.store.alertDays) });
}

async function remove(req, res) {
  const history = await StockAction.count({ where: { batchId: req.batch.id } });
  if (history > 0) {
    throw new HttpError(
      409,
      'This batch already has sales or write-offs recorded, so deleting it would break your reports. Set its quantity to 0 instead.'
    );
  }
  await req.batch.destroy();
  res.status(204).end();
}

const ACTION_TYPES = ['sold', 'returned', 'discounted', 'discarded'];

async function recordAction(req, res) {
  const { type, note } = req.body;
  const quantity = Number(req.body.quantity);
  const product = req.product;

  if (!ACTION_TYPES.includes(type)) throw new HttpError(400, 'Choose sold, returned, discounted or discarded.');
  if (!Number.isInteger(quantity) || quantity < 1) throw new HttpError(400, 'Quantity must be a whole number, 1 or more.');

  let discountPercent = null;
  if (type === 'discounted') {
    discountPercent = Number(req.body.discountPercent);
    if (!Number.isInteger(discountPercent) || discountPercent < 1 || discountPercent > 99) {
      throw new HttpError(400, 'Enter a discount between 1 and 99 percent.');
    }
    if (!product.sellPrice) throw new HttpError(400, `Set a selling price for ${product.name} before recording a discount.`);
  }

  const result = await sequelize.transaction(async (transaction) => {
    // row lock so two sales at once can't oversell
    const batch = await Batch.findByPk(req.batch.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (quantity > batch.quantity) {
      throw new HttpError(400, `Only ${batch.quantity} left in batch ${batch.batchNumber}.`);
    }

    const action = await StockAction.create(
      {
        type,
        quantity,
        discountPercent,
        note: note ? String(note).trim().slice(0, 255) : null,
        ...priceAndLoss(type, quantity, product, discountPercent),
        batchId: batch.id,
        productId: product.id,
        storeId: product.storeId,
        userId: req.user.id,
      },
      { transaction }
    );
    await batch.update({ quantity: batch.quantity - quantity }, { transaction });
    await clearNotificationsIfEmpty(batch, transaction);
    return { action, batch };
  });

  res.status(201).json({
    action: result.action,
    batch: describeBatch(result.batch, product, req.store.alertDays),
  });
}

module.exports = { update, remove, recordAction };

const { Op } = require('sequelize');
const { sequelize, Batch } = require('../models');
const { findProduct, sellOldestFirst } = require('../services/stock');
const HttpError = require('../util/httpError');

// the Sell screen: pick or scan a product and a quantity, the server works out
// which batches it comes from
async function quickSale(req, res) {
  const quantity = Number(req.body.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) throw new HttpError(400, 'Quantity must be a whole number, 1 or more.');

  const result = await sequelize.transaction(async (transaction) => {
    const product = await findProduct(
      req.store.id,
      { id: req.body.productId, barcode: req.body.barcode },
      transaction
    );
    if (!product) throw new HttpError(404, 'No product with that barcode in this shop.');

    const batches = await sellOldestFirst(product, quantity, { userId: req.user.id, transaction });
    const stockLeft = await Batch.sum('quantity', {
      where: { productId: product.id, quantity: { [Op.gt]: 0 } },
      transaction,
    });
    return { product, batches, stockLeft: stockLeft || 0 };
  });

  res.status(201).json({
    product: { id: result.product.id, name: result.product.name },
    quantity,
    batches: result.batches,
    stockLeft: result.stockLeft,
  });
}

module.exports = { quickSale };

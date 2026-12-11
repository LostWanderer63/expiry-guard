const crypto = require('crypto');
const { ValidationError } = require('sequelize');
const { sequelize, Store, StockAction } = require('../models');
const { addStock, findProduct, sellOldestFirst } = require('../services/stock');
const { readCsv, column, cleanNumber } = require('../util/csv');
const { parseDate, toDateOnly } = require('../util/dates');
const HttpError = require('../util/httpError');

const MAX_ROWS = 2000;

// Runs handleRow on every row of the uploaded CSV inside one transaction.
// A row that fails is reported and skipped, the rest still go in.
// With ?preview=1 everything is rolled back at the end, so the owner can check
// the results before importing for real.
async function runImport(req, res, handleRow) {
  if (!req.file) throw new HttpError(400, 'Choose a CSV file to upload.');
  const rows = readCsv(req.file.buffer);
  if (rows.length === 0) throw new HttpError(400, 'That file has a header but no rows.');
  if (rows.length > MAX_ROWS) throw new HttpError(400, `Split the file up, ${MAX_ROWS} rows at a time.`);

  const preview = req.query.preview === '1';
  const results = [];
  const seen = {};
  const transaction = await sequelize.transaction();

  try {
    // imports for one shop take turns: a second upload of the same file waits
    // here, then finds the first one's fingerprints and skips those rows
    await Store.findByPk(req.store.id, { lock: transaction.LOCK.UPDATE, transaction });

    for (let i = 0; i < rows.length; i++) {
      const rowNumber = i + 2; // row 1 is the header
      try {
        const outcome = await handleRow(rows[i], { transaction, seen });
        results.push({ row: rowNumber, status: outcome.skipped ? 'skipped' : 'ok', message: outcome.message });
      } catch (err) {
        if (!(err instanceof HttpError) && !(err instanceof ValidationError)) throw err;
        const message = err instanceof ValidationError ? err.errors.map((e) => e.message).join(' ') : err.message;
        results.push({ row: rowNumber, status: 'error', message });
      }
    }
    if (preview) await transaction.rollback();
    else await transaction.commit();
  } catch (err) {
    await transaction.rollback();
    throw err;
  }

  const count = (status) => results.filter((r) => r.status === status).length;
  res.json({
    preview,
    ok: count('ok'),
    skipped: count('skipped'),
    errors: count('error'),
    rows: results,
  });
}

// Each sales row gets a fingerprint from its contents. Importing the same file
// again finds the fingerprints already saved and skips those rows. Identical
// rows in one file (same item, qty and date, no bill number) are counted apart.
function fingerprint(parts, seen) {
  const key = parts.join('|').toLowerCase();
  seen[key] = (seen[key] || 0) + 1;
  return crypto.createHash('sha1').update(`${key}|${seen[key]}`).digest('hex');
}

async function importSales(req, res) {
  const store = req.store;
  const today = toDateOnly();

  await runImport(req, res, async (row, { transaction, seen }) => {
    const date = parseDate(column(row, 'date', 'saledate', 'billdate', 'invoicedate'));
    const barcode = column(row, 'barcode', 'ean');
    const name = column(row, 'product', 'productname', 'name', 'item', 'itemname');
    const quantity = Number(cleanNumber(column(row, 'quantity', 'qty', 'units')));
    const bill = column(row, 'bill', 'billno', 'billnumber', 'invoice', 'invoiceno', 'receipt');

    if (!date) throw new HttpError(400, 'Missing date, or not in a format like 31/12/2026.');
    if (date > today) throw new HttpError(400, 'The date is in the future.');
    if (!barcode && !name) throw new HttpError(400, 'Needs a product name or barcode.');
    if (!Number.isInteger(quantity) || quantity < 1) throw new HttpError(400, 'Quantity must be a whole number, 1 or more.');

    const product = await findProduct(store.id, { barcode, name }, transaction);
    if (!product) throw new HttpError(400, `"${name || barcode}" isn't in your products. Add it first.`);

    const importRef = fingerprint([date, barcode || name, quantity, bill], seen);
    const already = await StockAction.findOne({ where: { storeId: store.id, importRef }, transaction });
    if (already) return { skipped: true, message: 'Already imported.' };

    const batches = await sellOldestFirst(product, quantity, {
      userId: req.user.id,
      soldOn: date,
      importRef,
      transaction,
    });
    const from = batches.map((b) => `${b.batchNumber} (${b.quantity})`).join(', ');
    return { message: `${quantity} × ${product.name} from ${from}` };
  });
}

async function importProducts(req, res) {
  const store = req.store;

  await runImport(req, res, async (row, { transaction }) => {
    const expiryText = column(row, 'expiry', 'expirydate', 'exp', 'expdate', 'bestbefore');
    const expiryDate = parseDate(expiryText);
    if (!expiryDate) throw new HttpError(400, 'Missing expiry date, or not in a format like 31/12/2026.');

    const receivedText = column(row, 'received', 'receiveddate');
    const receivedDate = receivedText ? parseDate(receivedText) : undefined;
    if (receivedText && !receivedDate) throw new HttpError(400, 'Received date is not in a format like 31/12/2026.');

    const costPrice = column(row, 'costprice', 'cost', 'purchaseprice');
    const sellPrice = column(row, 'sellprice', 'sellingprice', 'mrp', 'price');

    const result = await addStock(
      store,
      {
        name: column(row, 'name', 'product', 'productname', 'item'),
        category: column(row, 'category'),
        barcode: column(row, 'barcode', 'ean'),
        costPrice: costPrice ? cleanNumber(costPrice) : undefined,
        sellPrice: sellPrice ? cleanNumber(sellPrice) : undefined,
      },
      {
        batchNumber: column(row, 'batch', 'batchnumber', 'batchno', 'lot'),
        quantity: Number(cleanNumber(column(row, 'quantity', 'qty'))),
        expiryDate,
        receivedDate,
      },
      transaction
    );

    const what = result.isNewProduct ? 'New product' : 'New batch of';
    return { message: `${what} ${result.product.name}: ${result.batch.quantity} in batch ${result.batch.batchNumber}` };
  });
}

module.exports = { importSales, importProducts };

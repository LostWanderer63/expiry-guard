const { daysLeft, toDateOnly } = require('../util/dates');

function expiryStatus(days, alertDays) {
  if (days < 0) return 'expired';
  if (days <= alertDays) return 'expiring';
  return 'safe';
}

function describeBatch(batch, product, alertDays, today = toDateOnly()) {
  const days = daysLeft(batch.expiryDate, today);
  const cost = product.costPrice || 0;
  return {
    id: batch.id,
    productId: product.id,
    productName: product.name,
    category: product.category,
    batchNumber: batch.batchNumber,
    quantity: batch.quantity,
    initialQuantity: batch.initialQuantity,
    expiryDate: batch.expiryDate,
    receivedDate: batch.receivedDate,
    daysLeft: days,
    status: expiryStatus(days, alertDays),
    costPrice: product.costPrice,
    sellPrice: product.sellPrice,
    value: round2(batch.quantity * cost),
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

module.exports = { expiryStatus, describeBatch, round2 };

// rule based, no AI here. gemini only turns this into a plan
const { Op, fn, col } = require('sequelize');
const { Batch, Product, StockAction } = require('../models');
const { DAY_MS, toDateOnly, daysLeft } = require('../util/dates');
const { round2 } = require('./expiry');

const SALES_WINDOW_DAYS = 30;
const LOSS_WINDOW_DAYS = 90;

async function dailySalesByProduct(storeId) {
  const since = new Date(Date.now() - SALES_WINDOW_DAYS * DAY_MS);
  const rows = await StockAction.findAll({
    attributes: [
      'productId',
      [fn('SUM', col('quantity')), 'units'],
      [fn('MIN', col('createdAt')), 'firstSale'],
    ],
    where: {
      storeId,
      type: { [Op.in]: ['sold', 'discounted'] },
      createdAt: { [Op.gte]: since },
    },
    group: ['productId'],
    raw: true,
  });

  const rates = new Map();
  for (const row of rows) {
    // new product: don't spread its sales over the full 30 days
    const daysOfHistory = (Date.now() - new Date(row.firstSale).getTime()) / DAY_MS;
    const window = Math.min(SALES_WINDOW_DAYS, Math.max(7, daysOfHistory));
    rates.set(row.productId, Number(row.units) / window);
  }
  return rates;
}

// stays above cost until the last 3 days
function suggestDiscount({ daysLeft: days, leftoverRatio, costPrice, sellPrice }) {
  if (!sellPrice) return null;

  let percent;
  if (days <= 1) percent = 40;
  else if (days <= 3) percent = 25;
  else if (days <= 7) percent = 15;
  else percent = 10;
  if (leftoverRatio > 0.5) percent += 10;
  percent = Math.min(60, percent);

  let cappedAtCost = false;
  if (days > 3 && costPrice && sellPrice > costPrice) {
    // written this way round so 45/50 gives 10, not 9.999...
    const maxKeepingMargin = Math.floor(((sellPrice - costPrice) * 100) / sellPrice);
    if (percent > maxKeepingMargin) {
      percent = maxKeepingMargin;
      cappedAtCost = true;
    }
  }

  percent = Math.floor(percent / 5) * 5;
  if (percent < 5) return null;

  return {
    percent,
    newPrice: round2(sellPrice * (1 - percent / 100)),
    cappedAtCost,
  };
}

async function computeInsights(store) {
  const today = toDateOnly();
  const [batches, rates] = await Promise.all([
    Batch.findAll({
      where: { quantity: { [Op.gt]: 0 } },
      include: [{ model: Product, as: 'product', where: { storeId: store.id } }],
      order: [['expiryDate', 'ASC']],
    }),
    dailySalesByProduct(store.id),
  ]);

  // FIFO: oldest expiry gets the sales first
  const soldSoFar = new Map();
  const unsoldRisk = [];
  const discounts = [];

  for (const batch of batches) {
    const days = daysLeft(batch.expiryDate, today);
    if (days < 0) continue; // already expired: that's a loss, not a prediction

    const product = batch.product;
    const rate = rates.get(product.id) || 0;
    const usedByEarlier = soldSoFar.get(product.id) || 0;
    const sellableByExpiry = rate * (days + 1);
    const expectedSold = Math.min(batch.quantity, Math.max(0, sellableByExpiry - usedByEarlier));
    soldSoFar.set(product.id, usedByEarlier + expectedSold);

    const leftover = Math.round(batch.quantity - expectedSold);
    const leftoverRatio = leftover / batch.quantity;
    const base = {
      batchId: batch.id,
      productId: product.id,
      productName: product.name,
      batchNumber: batch.batchNumber,
      quantity: batch.quantity,
      daysLeft: days,
      dailySales: round2(rate),
    };

    const horizon = Math.max(store.alertDays * 3, 30);
    if (leftover > 0 && days <= horizon) {
      unsoldRisk.push({
        ...base,
        expectedLeftover: leftover,
        valueAtRisk: round2(leftover * (product.costPrice || 0)),
        basis:
          rate > 0
            ? `Sells about ${formatRate(rate)} a day`
            : `No sales recorded in the last ${SALES_WINDOW_DAYS} days`,
      });
    }

    if (leftover > 0 && days <= Math.max(store.alertDays * 2, 14)) {
      const suggestion = suggestDiscount({
        daysLeft: days,
        leftoverRatio,
        costPrice: product.costPrice,
        sellPrice: product.sellPrice,
      });
      if (suggestion) {
        discounts.push({
          ...base,
          sellPrice: product.sellPrice,
          suggestedPercent: suggestion.percent,
          newPrice: suggestion.newPrice,
          reason: discountReason(days, leftover, batch.quantity, suggestion.cappedAtCost),
        });
      }
    }
  }

  unsoldRisk.sort((a, b) => b.valueAtRisk - a.valueAtRisk);
  discounts.sort((a, b) => a.daysLeft - b.daysLeft);

  return {
    unsoldRisk,
    discounts,
    repeatLosses: await repeatLosses(store.id),
    salesWindowDays: SALES_WINDOW_DAYS,
    lossWindowDays: LOSS_WINDOW_DAYS,
  };
}

async function repeatLosses(storeId) {
  const since = new Date(Date.now() - LOSS_WINDOW_DAYS * DAY_MS);
  const discards = await StockAction.findAll({
    where: { storeId, type: 'discarded', createdAt: { [Op.gte]: since } },
    include: [
      { model: Product, as: 'product', paranoid: false, attributes: ['id', 'name'] },
      { model: Batch, as: 'batch', attributes: ['id', 'initialQuantity'] },
    ],
  });

  const byProduct = new Map();
  for (const action of discards) {
    const entry = byProduct.get(action.productId) || {
      productId: action.productId,
      productName: action.product.name,
      batches: new Map(),
      unitsDiscarded: 0,
      lossAmount: 0,
    };
    entry.batches.set(action.batchId, action.batch.initialQuantity);
    entry.unitsDiscarded += action.quantity;
    entry.lossAmount += action.lossAmount;
    byProduct.set(action.productId, entry);
  }

  return [...byProduct.values()]
    .filter((entry) => entry.batches.size >= 2)
    .map((entry) => {
      const unitsReceived = [...entry.batches.values()].reduce((a, b) => a + b, 0);
      const wastePercent = unitsReceived ? Math.round((entry.unitsDiscarded / unitsReceived) * 100) : 0;
      return {
        productId: entry.productId,
        productName: entry.productName,
        batchesLost: entry.batches.size,
        unitsDiscarded: entry.unitsDiscarded,
        lossAmount: round2(entry.lossAmount),
        wastePercent,
        suggestion:
          wastePercent >= 25
            ? `About ${wastePercent}% of each batch gets thrown away. Order smaller batches more often.`
            : 'Losses keep coming back. Put this product at the front of the shelf and check it weekly.',
      };
    })
    .sort((a, b) => b.lossAmount - a.lossAmount);
}

function formatRate(rate) {
  return rate >= 10 ? Math.round(rate) : rate.toFixed(1).replace(/\.0$/, '');
}

function discountReason(days, leftover, quantity, cappedAtCost) {
  let when = `${days} days left`;
  if (days === 0) when = 'Expires today';
  if (days === 1) when = '1 day left';
  const unsold = `about ${leftover} of ${quantity} likely to stay unsold`;
  return `${when}, ${unsold}.${cappedAtCost ? ' Kept above cost price.' : ''}`;
}

module.exports = { computeInsights, suggestDiscount };

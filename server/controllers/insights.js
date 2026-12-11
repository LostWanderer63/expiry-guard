const { computeInsights } = require('../services/insights');
const gemini = require('../services/gemini');
const { buildDashboard } = require('./dashboard');

async function get(req, res) {
  const insights = await computeInsights(req.store);
  res.json({ ...insights, aiEnabled: gemini.isEnabled() });
}

async function advice(req, res) {
  const [insights, summary] = await Promise.all([computeInsights(req.store), buildDashboard(req.store)]);

  const trimmed = {
    unsoldRisk: insights.unsoldRisk.slice(0, 10),
    discounts: insights.discounts.slice(0, 10),
    repeatLosses: insights.repeatLosses.slice(0, 5),
  };
  const dashboardSummary = {
    counts: summary.counts,
    valueAtRisk: summary.valueAtRisk,
    attention: summary.attention.slice(0, 15).map((b) => ({
      product: b.productName,
      batch: b.batchNumber,
      quantity: b.quantity,
      daysLeft: b.daysLeft,
      costPrice: b.costPrice,
      sellPrice: b.sellPrice,
    })),
  };

  if (dashboardSummary.attention.length === 0 && trimmed.unsoldRisk.length === 0 && trimmed.repeatLosses.length === 0) {
    return res.json({ advice: '- Nothing is close to expiry and no losses keep repeating. No action needed today.' });
  }

  const text = await gemini.planForToday(req.store, trimmed, dashboardSummary);
  res.json({ advice: text });
}

module.exports = { get, advice };

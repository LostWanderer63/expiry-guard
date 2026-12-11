const { sequelize, Store, StoreMember, User } = require('../models');
const { sendDigest } = require('../services/alerts');
const pick = require('../util/pick');
const HttpError = require('../util/httpError');

const FIELDS = ['name', 'type', 'address', 'alertDays', 'alertEmail', 'whatsappNumber', 'currency'];

// saved as digits with the country code, which is what the WhatsApp API wants
function cleanWhatsappNumber(value) {
  const digits = String(value || '').replace(/[\s()+-]/g, '');
  if (!digits) return null;
  if (!/^\d{11,15}$/.test(digits)) {
    throw new HttpError(400, 'Enter the WhatsApp number with its country code, like +91 98765 43210.');
  }
  return digits;
}

function cleanStoreInput(body) {
  const data = pick(body, FIELDS);
  if (typeof data.name === 'string') data.name = data.name.trim();
  if (data.alertEmail === '') data.alertEmail = null;
  if (data.whatsappNumber !== undefined) data.whatsappNumber = cleanWhatsappNumber(data.whatsappNumber);
  if (typeof data.currency === 'string') data.currency = data.currency.trim().toUpperCase();
  return data;
}

// the client needs to know the user's role in each store to show the right buttons
function withRole(store, role) {
  return { ...store.toJSON(), role };
}

async function list(req, res) {
  const memberships = await StoreMember.findAll({
    where: { userId: req.user.id },
    include: [{ model: Store, as: 'store' }],
    order: [[{ model: Store, as: 'store' }, 'createdAt', 'ASC']],
  });
  res.json({ stores: memberships.map((m) => withRole(m.store, m.role)) });
}

async function create(req, res) {
  const store = await sequelize.transaction(async (transaction) => {
    const created = await Store.create({ ...cleanStoreInput(req.body), userId: req.user.id }, { transaction });
    await StoreMember.create({ storeId: created.id, userId: req.user.id, role: 'owner' }, { transaction });
    return created;
  });
  res.status(201).json({ store: withRole(store, 'owner') });
}

async function get(req, res) {
  res.json({ store: withRole(req.store, req.role) });
}

async function update(req, res) {
  await req.store.update(cleanStoreInput(req.body));
  res.json({ store: withRole(req.store, req.role) });
}

// cascades to products, batches, history and team
async function remove(req, res) {
  await req.store.destroy();
  res.status(204).end();
}

async function sendAlertNow(req, res) {
  const owner = await User.findByPk(req.store.userId);
  res.json(await sendDigest(req.store, owner));
}

module.exports = { list, create, get, update, remove, sendAlertNow };

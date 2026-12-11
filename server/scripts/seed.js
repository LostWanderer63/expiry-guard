// demo data. owner login: demo@expiryguard.local / demo12345
// staff login: staff@expiryguard.local / demo12345 (re-run resets it)
require('dotenv').config({ quiet: true, path: require('path').join(__dirname, '..', '.env') });

const bcrypt = require('bcryptjs');
const { sequelize, User, Store, StoreMember, Product, Batch, StockAction } = require('../models');
const { ensureDatabase } = require('../util/database');
const { runMigrations } = require('../util/migrate');
const { priceAndLoss } = require('../services/stock');
const { createNotifications } = require('../services/alerts');
const { toDateOnly, addDays, DAY_MS } = require('../util/dates');

const DEMO_EMAIL = 'demo@expiryguard.local';
const STAFF_EMAIL = 'staff@expiryguard.local';
const DEMO_PASSWORD = 'demo12345';
const today = toDateOnly();
let ownerId;

async function record(batch, product, { type, qty, daysAgo, pct = null }) {
  const when = new Date(Date.now() - daysAgo * DAY_MS);
  await StockAction.create({
    type,
    quantity: qty,
    discountPercent: pct,
    ...priceAndLoss(type, qty, product, pct),
    batchId: batch.id,
    productId: product.id,
    storeId: product.storeId,
    userId: ownerId,
    createdAt: when,
    updatedAt: when,
  });
}

async function oldBatch(product, batchNumber, expiresInDays, events) {
  const initial = events.reduce((sum, e) => sum + e.qty, 0);
  const batch = await Batch.create({
    productId: product.id,
    batchNumber,
    quantity: 0,
    initialQuantity: initial,
    expiryDate: addDays(today, expiresInDays),
    receivedDate: addDays(today, -35),
  });
  for (const event of events) await record(batch, product, event);
}

function salesHistory(perDay, every = 3) {
  const events = [];
  for (let daysAgo = 29; daysAgo >= 1; daysAgo -= every) {
    const qty = Math.max(1, Math.round(perDay * every));
    events.push({ type: 'sold', qty, daysAgo });
  }
  return events;
}

async function addProduct(store, data) {
  const { batches = [], history = [], ...fields } = data;
  const product = await Product.create({ ...fields, storeId: store.id });
  for (const [batchNumber, quantity, expiresInDays] of batches) {
    await Batch.create({
      productId: product.id,
      batchNumber,
      quantity,
      initialQuantity: quantity,
      expiryDate: addDays(today, expiresInDays),
      receivedDate: addDays(today, Math.min(-1, expiresInDays - 10)),
    });
  }
  for (const [batchNumber, expiresInDays, events] of history) {
    await oldBatch(product, batchNumber, expiresInDays, events);
  }
  return product;
}

async function findOrCreateUser(name, email) {
  const user = await User.findOne({ where: { email } });
  if (user) return user;
  return User.create({ name, email, passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10) });
}

async function seed() {
  await ensureDatabase();
  await runMigrations();

  const user = await findOrCreateUser('Demo Owner', DEMO_EMAIL);
  const staff = await findOrCreateUser('Ravi (staff)', STAFF_EMAIL);
  ownerId = user.id;
  await Store.destroy({ where: { userId: user.id } });

  const grocery = await Store.create({
    name: 'Greenleaf Grocers',
    type: 'grocery',
    address: '14 Market Road',
    alertDays: 5,
    currency: 'INR',
    userId: user.id,
  });
  await StoreMember.create({ storeId: grocery.id, userId: user.id, role: 'owner' });
  await StoreMember.create({ storeId: grocery.id, userId: staff.id, role: 'staff' });

  await addProduct(grocery, {
    name: 'Toned Milk 500 ml', category: 'Dairy', costPrice: 26, sellPrice: 30,
    batches: [['M-1209', 12, 1], ['M-1211', 40, 3]],
    history: [['M-1201', -2, salesHistory(16, 2)]],
  });
  await addProduct(grocery, {
    name: 'Brown Bread 400 g', category: 'Bakery', costPrice: 38, sellPrice: 50,
    batches: [['BB-332', 8, -1], ['BB-335', 20, 2]],
    history: [
      ['BB-310', -40, [{ type: 'sold', qty: 14, daysAgo: 44 }, { type: 'discarded', qty: 6, daysAgo: 40 }]],
      ['BB-321', -20, [{ type: 'sold', qty: 15, daysAgo: 23 }, { type: 'discarded', qty: 5, daysAgo: 20 }]],
      ['BB-328', -8, [...salesHistory(5, 4).slice(-3), { type: 'discarded', qty: 7, daysAgo: 8 }]],
    ],
  });
  await addProduct(grocery, {
    name: 'Greek Yogurt 400 g', category: 'Dairy', costPrice: 70, sellPrice: 95,
    batches: [['GY-88', 24, 4]],
    history: [['GY-80', -3, salesHistory(2)]],
  });
  await addProduct(grocery, {
    name: 'Fresh Paneer 200 g', category: 'Dairy', costPrice: 75, sellPrice: 90,
    batches: [['PN-51', 10, 6]],
    history: [['PN-44', -1, salesHistory(1)]],
  });
  await addProduct(grocery, {
    name: 'Orange Juice 1 L', category: 'Beverages', costPrice: 95, sellPrice: 125,
    batches: [['OJ-2207', 30, 20]],
    history: [['OJ-2190', 40, [{ type: 'sold', qty: 4, daysAgo: 26 }, { type: 'sold', qty: 3, daysAgo: 12 }, { type: 'sold', qty: 2, daysAgo: 4 }]]],
  });
  await addProduct(grocery, {
    name: 'Basmati Rice 5 kg', category: 'Staples', costPrice: 520, sellPrice: 640,
    batches: [['BR-901', 15, 240]],
    history: [['BR-880', 200, salesHistory(0.7, 6)]],
  });
  await addProduct(grocery, {
    name: 'Salted Potato Chips 52 g', category: 'Snacks', costPrice: 15, sellPrice: 20,
    batches: [['PC-77', 60, 45]],
    history: [['PC-70', 30, salesHistory(4)]],
  });
  await addProduct(grocery, {
    name: 'Farm Eggs, tray of 12', category: 'Dairy', costPrice: 66, sellPrice: 84,
    batches: [['EG-14', 6, -2], ['EG-15', 30, 9]],
    history: [['EG-12', -6, [...salesHistory(3), { type: 'discounted', qty: 4, daysAgo: 7, pct: 20 }]]],
  });
  await addProduct(grocery, {
    name: 'Chocolate Muffins, pack of 4', category: 'Bakery', costPrice: 60, sellPrice: 85,
    batches: [['MF-19', 6, 0]],
    history: [
      ['MF-11', -30, [{ type: 'sold', qty: 8, daysAgo: 33 }, { type: 'discarded', qty: 4, daysAgo: 30 }]],
      ['MF-15', -12, [...salesHistory(1, 5).slice(-3), { type: 'discounted', qty: 2, daysAgo: 13, pct: 30 }, { type: 'discarded', qty: 3, daysAgo: 12 }]],
    ],
  });
  await addProduct(grocery, {
    name: 'Masala Instant Noodles 70 g', category: 'Snacks', costPrice: 11, sellPrice: 14,
    batches: [['IN-5', 120, 150]],
    history: [['IN-2', 90, salesHistory(6)]],
  });

  const pharmacy = await Store.create({
    name: 'Greenleaf Pharmacy',
    type: 'pharmacy',
    address: '16 Market Road',
    alertDays: 30,
    currency: 'INR',
    userId: user.id,
  });
  await StoreMember.create({ storeId: pharmacy.id, userId: user.id, role: 'owner' });

  await addProduct(pharmacy, {
    name: 'Paracetamol 500 mg, strip of 10', category: 'Medicine', costPrice: 18, sellPrice: 25,
    batches: [['PCM2309', 40, 25]],
    history: [['PCM2301', 300, salesHistory(1.5)]],
  });
  await addProduct(pharmacy, {
    name: 'Herbal Cough Syrup 100 ml', category: 'Medicine', costPrice: 85, sellPrice: 115,
    batches: [['CS-441', 12, 12]],
    history: [['CS-430', 200, [{ type: 'sold', qty: 2, daysAgo: 20 }, { type: 'sold', qty: 1, daysAgo: 6 }]]],
  });
  await addProduct(pharmacy, {
    name: 'Vitamin C 500 mg, 30 tablets', category: 'Supplements', costPrice: 120, sellPrice: 160,
    batches: [['VC-77', 20, 200]],
    history: [['VC-70', 300, salesHistory(0.5, 5)]],
  });
  await addProduct(pharmacy, {
    name: 'ORS Sachet, orange', category: 'Medicine', costPrice: 18, sellPrice: 22,
    batches: [['ORS-1', 4, -5], ['ORS-2', 50, 180]],
    history: [['ORS-0', -5, salesHistory(1.2)]],
  });

  await createNotifications(grocery);
  await createNotifications(pharmacy);

  console.log(`Demo data ready. Owner: ${DEMO_EMAIL}, staff: ${STAFF_EMAIL}, password ${DEMO_PASSWORD}`);
}

seed()
  .catch((err) => {
    console.error('Seeding failed:', err);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());

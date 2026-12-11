// shared setup for the API tests: a fresh in-memory sqlite database with the
// real migrations applied, and helpers to make users, stores and stock
process.env.NODE_ENV = 'test';
process.env.DB_DIALECT = 'sqlite';
process.env.DB_STORAGE = ':memory:';
process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../app');
const { User, Store, StoreMember, Product, Batch } = require('../models');
const { runMigrations } = require('../util/migrate');
const { signToken } = require('../middleware/auth');
const { addDays, toDateOnly } = require('../util/dates');

const PASSWORD = 'password123';

function api() {
  return request(app);
}

async function makeUser(name) {
  const email = `${name.toLowerCase()}@test.local`;
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(PASSWORD, 4) });
  return { user, email, auth: { Authorization: `Bearer ${signToken(user)}` } };
}

async function makeStore(owner, fields = {}) {
  const store = await Store.create({ name: 'Corner Shop', alertDays: 5, userId: owner.user.id, ...fields });
  await StoreMember.create({ storeId: store.id, userId: owner.user.id, role: 'owner' });
  return store;
}

async function addMember(store, person, role) {
  await StoreMember.create({ storeId: store.id, userId: person.user.id, role });
}

// batches is a list of [batchNumber, quantity, days until expiry]
async function makeProduct(store, fields, batches = []) {
  const product = await Product.create({ costPrice: 20, sellPrice: 30, ...fields, storeId: store.id });
  for (const [batchNumber, quantity, days] of batches) {
    await Batch.create({
      productId: product.id,
      batchNumber,
      quantity,
      initialQuantity: quantity,
      expiryDate: addDays(toDateOnly(), days),
    });
  }
  return product;
}

module.exports = { api, runMigrations, makeUser, makeStore, addMember, makeProduct, PASSWORD };

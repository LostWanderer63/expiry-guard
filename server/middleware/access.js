// loads the store, product or batch named in the url and checks the signed-in
// user is a member of that store. sets req.store and req.role (owner, manager or staff)
const { Store, StoreMember, Product, Batch } = require('../models');
const HttpError = require('../util/httpError');

function idParam(req, name) {
  const id = Number(req.params[name]);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, 'Not found.');
  return id;
}

function findMembership(storeId, userId) {
  return StoreMember.findOne({
    where: { storeId, userId },
    include: [{ model: Store, as: 'store' }],
  });
}

async function loadStore(req, res, next) {
  const member = await findMembership(idParam(req, 'storeId'), req.user.id);
  if (!member) throw new HttpError(404, 'Store not found.');
  req.store = member.store;
  req.role = member.role;
  next();
}

async function loadProduct(req, res, next) {
  const product = await Product.findByPk(idParam(req, 'productId'));
  const member = product && (await findMembership(product.storeId, req.user.id));
  if (!member) throw new HttpError(404, 'Product not found.');
  req.product = product;
  req.store = member.store;
  req.role = member.role;
  next();
}

async function loadBatch(req, res, next) {
  const batch = await Batch.findByPk(idParam(req, 'batchId'), {
    include: [{ model: Product, as: 'product' }],
  });
  const member = batch && batch.product && (await findMembership(batch.product.storeId, req.user.id));
  if (!member) throw new HttpError(404, 'Batch not found.');
  req.batch = batch;
  req.product = batch.product;
  req.store = member.store;
  req.role = member.role;
  next();
}

const RANK = { staff: 1, manager: 2, owner: 3 };

// use after one of the loaders above, e.g. router.get(path, loadStore, requireRole('manager'), handler)
function requireRole(role) {
  return (req, res, next) => {
    if (RANK[req.role] < RANK[role]) {
      const who = role === 'owner' ? 'the shop owner' : 'the owner or a manager';
      throw new HttpError(403, `Only ${who} can do that.`);
    }
    next();
  };
}

module.exports = { loadStore, loadProduct, loadBatch, requireRole };

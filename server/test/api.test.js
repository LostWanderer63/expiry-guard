const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { api, runMigrations, makeUser, makeStore, addMember, makeProduct, PASSWORD } = require('./setup');
const webpush = require('web-push');
const { Batch, StockAction, Notification, PushSubscription } = require('../models');
const { createNotifications } = require('../services/alerts');
const { toDateOnly, addDays } = require('../util/dates');
const mail = require('../services/mail');
const whatsapp = require('../services/whatsapp');

// catch emails and whatsapp messages instead of sending them
const sentMail = [];
mail.sendMail = async (message) => {
  sentMail.push(message);
  return { sent: true };
};
const sentWhatsapp = [];
whatsapp.sendTemplate = async (to, params) => {
  sentWhatsapp.push({ to, params });
  return { sent: true };
};

let owner, staff, manager, stranger, store;

before(async () => {
  await runMigrations();
  owner = await makeUser('Owner');
  staff = await makeUser('Staff');
  manager = await makeUser('Manager');
  stranger = await makeUser('Stranger');
  store = await makeStore(owner);
  await addMember(store, staff, 'staff');
  await addMember(store, manager, 'manager');
});

test('register creates the account and its first shop', async () => {
  const res = await api()
    .post('/api/auth/register')
    .send({ name: 'Asha', email: 'Asha@Test.local', password: 'longenough', storeName: 'Asha Medicals', storeType: 'pharmacy' });
  assert.equal(res.status, 201);

  const stores = await api().get('/api/stores').set('Authorization', `Bearer ${res.body.token}`);
  assert.equal(stores.body.stores.length, 1);
  assert.equal(stores.body.stores[0].name, 'Asha Medicals');
  assert.equal(stores.body.stores[0].role, 'owner');
});

test('login checks the password', async () => {
  const good = await api().post('/api/auth/login').send({ email: owner.email, password: PASSWORD });
  assert.equal(good.status, 200);
  const bad = await api().post('/api/auth/login').send({ email: owner.email, password: 'wrong-password' });
  assert.equal(bad.status, 401);
});

test('a request with no body gets a normal error, not a crash', async () => {
  const login = await api().post('/api/auth/login');
  assert.equal(login.status, 401);
  const unsubscribe = await api().post('/api/push/unsubscribe').set(staff.auth);
  assert.equal(unsubscribe.status, 204);
});

test('routes need a token', async () => {
  const res = await api().get('/api/stores');
  assert.equal(res.status, 401);
});

test('people outside the shop get a 404', async () => {
  const res = await api().get(`/api/stores/${store.id}/dashboard`).set(stranger.auth);
  assert.equal(res.status, 404);
});

test('roles limit what each person can do', async () => {
  const product = await makeProduct(store, { name: 'Role Test Biscuits' }, [['RT-1', 10, 30]]);

  const staffEdit = await api().patch(`/api/products/${product.id}`).set(staff.auth).send({ sellPrice: 1 });
  assert.equal(staffEdit.status, 403);
  const staffReports = await api().get(`/api/stores/${store.id}/reports`).set(staff.auth);
  assert.equal(staffReports.status, 403);
  const staffSettings = await api().patch(`/api/stores/${store.id}`).set(staff.auth).send({ name: 'Mine now' });
  assert.equal(staffSettings.status, 403);

  const managerEdit = await api().patch(`/api/products/${product.id}`).set(manager.auth).send({ sellPrice: 35 });
  assert.equal(managerEdit.status, 200);
  const managerSettings = await api().patch(`/api/stores/${store.id}`).set(manager.auth).send({ name: 'x' });
  assert.equal(managerSettings.status, 403);

  const staffSale = await api().post(`/api/stores/${store.id}/sales`).set(staff.auth).send({ productId: product.id, quantity: 2 });
  assert.equal(staffSale.status, 201);
});

test('quick sale takes from the batch that expires first and skips expired ones', async () => {
  const product = await makeProduct(store, { name: 'Curd 400 g', barcode: '8901111111111' }, [
    ['OLD', 5, -1],
    ['SOON', 2, 3],
    ['LATER', 10, 10],
  ]);

  const res = await api().post(`/api/stores/${store.id}/sales`).set(staff.auth).send({ barcode: '8901111111111', quantity: 4 });
  assert.equal(res.status, 201);
  assert.deepEqual(
    res.body.batches.map((b) => [b.batchNumber, b.quantity]),
    [['SOON', 2], ['LATER', 2]]
  );

  const batches = await Batch.findAll({ where: { productId: product.id }, order: [['expiryDate', 'ASC']] });
  assert.deepEqual(batches.map((b) => b.quantity), [5, 0, 8]);

  const action = await StockAction.findOne({ where: { productId: product.id } });
  assert.equal(action.userId, staff.user.id);

  const tooMany = await api().post(`/api/stores/${store.id}/sales`).set(staff.auth).send({ productId: product.id, quantity: 9 });
  assert.equal(tooMany.status, 400);
  assert.match(tooMany.body.message, /Only 8/);
});

test('product list can look up a barcode', async () => {
  await makeProduct(store, { name: 'Barcode Soap', barcode: '8902222222222' });
  const res = await api().get(`/api/stores/${store.id}/products?barcode=8902222222222`).set(staff.auth);
  assert.equal(res.body.products.length, 1);
  assert.equal(res.body.products[0].name, 'Barcode Soap');
});

function csv(lines) {
  return Buffer.from(lines.join('\n'));
}

test('sales CSV: preview changes nothing, import applies, importing again skips', async () => {
  const product = await makeProduct(store, { name: 'Import Milk' }, [['IM-1', 20, 5]]);
  const yesterday = addDays(toDateOnly(), -1).split('-').reverse().join('/');
  const file = csv([
    'Date,Product,Qty,Bill No',
    `${yesterday},Import Milk,3,B101`,
    `${yesterday},import milk,2,B102`,
    `${yesterday},Unknown Thing,1,B103`,
    `${yesterday},Import Milk,abc,B104`,
  ]);
  const url = `/api/stores/${store.id}/import/sales`;

  const preview = await api().post(`${url}?preview=1`).set(manager.auth).attach('file', file, 'sales.csv');
  assert.equal(preview.status, 200);
  assert.equal(preview.body.ok, 2);
  assert.equal(preview.body.errors, 2);
  assert.equal((await Batch.findOne({ where: { productId: product.id } })).quantity, 20);

  const real = await api().post(url).set(manager.auth).attach('file', file, 'sales.csv');
  assert.equal(real.body.ok, 2);
  assert.equal((await Batch.findOne({ where: { productId: product.id } })).quantity, 15);

  const again = await api().post(url).set(manager.auth).attach('file', file, 'sales.csv');
  assert.equal(again.body.ok, 0);
  assert.equal(again.body.skipped, 2);
  assert.equal((await Batch.findOne({ where: { productId: product.id } })).quantity, 15);

  const sale = await StockAction.findOne({ where: { productId: product.id } });
  assert.equal(toDateOnly(sale.createdAt), addDays(toDateOnly(), -1));
});

test('sales CSV needs the manager role and a .csv file', async () => {
  const url = `/api/stores/${store.id}/import/sales`;
  const asStaff = await api().post(url).set(staff.auth).attach('file', csv(['Date,Product,Qty']), 'sales.csv');
  assert.equal(asStaff.status, 403);
  const notCsv = await api().post(url).set(manager.auth).attach('file', csv(['x']), 'sales.xlsx');
  assert.equal(notCsv.status, 400);
});

test('product CSV adds new products and batches, and reports bad rows', async () => {
  const file = csv([
    'Name,Category,Barcode,Cost Price,MRP,Batch No,Qty,Expiry',
    'Cough Syrup 100ml,Medicine,890333,80,₹115.00,CS-9,12,08/2027',
    'Cough Syrup 100ml,Medicine,890333,80,115,CS-10,6,31/12/2027',
    'Cough Syrup 100ml,Medicine,890333,80,115,CS-10,6,31/12/2027',
    'Vitamin C,Supplements,,120,160,VC-1,10,not a date',
  ]);
  const res = await api().post(`/api/stores/${store.id}/import/products`).set(manager.auth).attach('file', file, 'products.csv');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.rows.map((r) => r.status), ['ok', 'ok', 'error', 'error']);
  assert.match(res.body.rows[0].message, /New product/);
  assert.match(res.body.rows[1].message, /New batch of/);
  assert.match(res.body.rows[2].message, /already in stock/);

  const list = await api().get(`/api/stores/${store.id}/products?barcode=890333`).set(manager.auth);
  assert.equal(list.body.products[0].stock, 18);
  assert.equal(list.body.products[0].nextExpiry, '2027-08-31');
});

test('logout makes the old token stop working on every device', async () => {
  const person = await makeUser('Leaver');
  const login = await api().post('/api/auth/login').send({ email: person.email, password: PASSWORD });
  const otherDevice = { Authorization: `Bearer ${login.body.token}` };
  await api().post('/api/push/subscribe').set(person.auth).send({ endpoint: 'https://fcm.googleapis.com/fcm/send/leaver', keys: { p256dh: 'p', auth: 'a' } });

  const out = await api().post('/api/auth/logout').set(person.auth);
  assert.equal(out.status, 204);
  assert.equal((await api().get('/api/auth/me').set(person.auth)).status, 401);
  assert.equal((await api().get('/api/auth/me').set(otherDevice)).status, 401);
  assert.equal(await PushSubscription.count({ where: { userId: person.user.id } }), 0);

  const again = await api().post('/api/auth/login').send({ email: person.email, password: PASSWORD });
  assert.equal((await api().get('/api/auth/me').set('Authorization', `Bearer ${again.body.token}`)).status, 200);
});

test('forgot password emails a link that works once and logs out old sessions', async () => {
  const person = await makeUser('Forgetful');
  await api().post('/api/push/subscribe').set(person.auth).send({ endpoint: 'https://fcm.googleapis.com/fcm/send/forgetful', keys: { p256dh: 'p', auth: 'a' } });
  assert.equal(await PushSubscription.count({ where: { userId: person.user.id } }), 1);
  sentMail.length = 0;

  const unknown = await api().post('/api/auth/forgot-password').send({ email: 'nobody@test.local' });
  assert.equal(unknown.status, 200);
  assert.equal(sentMail.length, 0);

  const known = await api().post('/api/auth/forgot-password').send({ email: person.email });
  assert.equal(known.body.message, unknown.body.message);
  assert.equal(sentMail.length, 1);
  const token = sentMail[0].text.match(/token=([a-f0-9]+)/)[1];

  const reset = await api().post('/api/auth/reset-password').send({ token, password: 'brand-new-pass' });
  assert.equal(reset.status, 200);

  const oldSession = await api().get('/api/auth/me').set(person.auth);
  assert.equal(oldSession.status, 401);
  assert.equal(await PushSubscription.count({ where: { userId: person.user.id } }), 0);

  const login = await api().post('/api/auth/login').send({ email: person.email, password: 'brand-new-pass' });
  assert.equal(login.status, 200);

  const reuse = await api().post('/api/auth/reset-password').send({ token, password: 'another-pass' });
  assert.equal(reuse.status, 400);
});

test('owner invites staff, the right person accepts', async () => {
  const newbie = await makeUser('Newbie');
  const res = await api().post(`/api/stores/${store.id}/team/invites`).set(owner.auth).send({ email: newbie.email, role: 'staff' });
  assert.equal(res.status, 201);
  const token = new URL(res.body.link).searchParams.get('token');

  const info = await api().get(`/api/invites/${token}`);
  assert.equal(info.body.storeName, 'Corner Shop');
  assert.equal(info.body.hasAccount, true);

  const wrongPerson = await api().post('/api/invites/accept').set(stranger.auth).send({ token });
  assert.equal(wrongPerson.status, 403);

  const accepted = await api().post('/api/invites/accept').set(newbie.auth).send({ token });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.store.role, 'staff');

  const team = await api().get(`/api/stores/${store.id}/team`).set(owner.auth);
  assert.ok(team.body.members.some((m) => m.email === newbie.email && m.role === 'staff'));

  const usedAgain = await api().post('/api/invites/accept').set(newbie.auth).send({ token });
  assert.equal(usedAgain.status, 404);
});

test('owner can change roles and remove people, but not the owner', async () => {
  const temp = await makeUser('Temp');
  await addMember(store, temp, 'staff');

  const promote = await api().patch(`/api/stores/${store.id}/team/${temp.user.id}`).set(owner.auth).send({ role: 'manager' });
  assert.equal(promote.body.role, 'manager');

  const removeOwner = await api().delete(`/api/stores/${store.id}/team/${owner.user.id}`).set(owner.auth);
  assert.equal(removeOwner.status, 400);

  const remove = await api().delete(`/api/stores/${store.id}/team/${temp.user.id}`).set(owner.auth);
  assert.equal(remove.status, 204);
  const after = await api().get(`/api/stores/${store.id}/dashboard`).set(temp.auth);
  assert.equal(after.status, 404);
});

test('notifications go to every member once, and clear when the batch is gone', async () => {
  const shop = await makeStore(owner, { name: 'Notify Shop' });
  await addMember(shop, staff, 'staff');
  const product = await makeProduct(shop, { name: 'Bread' }, [['BR-1', 4, -1], ['BR-2', 6, 2], ['BR-3', 6, 40]]);

  assert.equal(await createNotifications(shop), 4); // 2 batches x 2 people
  assert.equal(await createNotifications(shop), 0); // no duplicates

  const list = await api().get('/api/notifications').set(staff.auth);
  const mine = list.body.notifications.filter((n) => n.storeId === shop.id);
  assert.equal(mine.length, 2);
  assert.ok(mine.every((n) => n.productId === product.id && !n.read));

  // discarding the expired batch marks its notification read
  const expired = await Batch.findOne({ where: { batchNumber: 'BR-1' } });
  await api().post(`/api/batches/${expired.id}/actions`).set(staff.auth).send({ type: 'discarded', quantity: 4 });
  const stillUnread = await Notification.count({ where: { userId: staff.user.id, storeId: shop.id, readAt: null } });
  assert.equal(stillUnread, 1);

  await api().post('/api/notifications/read-all').set(staff.auth);
  const count = await api().get('/api/notifications/unread-count').set(staff.auth);
  assert.equal(count.body.unread, 0);
});

test('owner can add a WhatsApp number and the alert goes to it', async () => {
  const shop = await makeStore(owner, { name: 'Chat Shop' });
  await makeProduct(shop, { name: 'Curd' }, [['CU-1', 3, -1], ['CU-2', 5, 2]]);

  const noCountryCode = await api().patch(`/api/stores/${shop.id}`).set(owner.auth).send({ whatsappNumber: '98765 43210' });
  assert.equal(noCountryCode.status, 400);

  const saved = await api().patch(`/api/stores/${shop.id}`).set(owner.auth).send({ whatsappNumber: '+91 98765-43210' });
  assert.equal(saved.body.store.whatsappNumber, '919876543210');

  const byManager = await api().patch(`/api/stores/${store.id}`).set(manager.auth).send({ whatsappNumber: '+91 90000 00000' });
  assert.equal(byManager.status, 403);

  sentWhatsapp.length = 0;
  const sent = await api().post(`/api/stores/${shop.id}/alerts/send`).set(owner.auth);
  assert.equal(sent.body.count, 2);
  assert.equal(sent.body.message, 'Found 2 batches to deal with. Emailed owner@test.local. Sent a WhatsApp message to +919876543210.');
  assert.equal(sentWhatsapp[0].to, '919876543210');
  assert.deepEqual(sentWhatsapp[0].params.slice(0, 3), ['Chat Shop', 1, 1]);

  const cleared = await api().patch(`/api/stores/${shop.id}`).set(owner.auth).send({ whatsappNumber: '' });
  assert.equal(cleared.body.store.whatsappNumber, null);
});

test('browser push: subscribe, get new notifications, drop dead subscriptions', async () => {
  const keys = webpush.generateVAPIDKeys();
  process.env.VAPID_PUBLIC_KEY = keys.publicKey;
  process.env.VAPID_PRIVATE_KEY = keys.privateKey;
  process.env.VAPID_SUBJECT = 'mailto:test@test.local';

  // pretend to be the push service
  const pushed = [];
  let serviceAnswers = 201;
  webpush.sendNotification = async (target, payload) => {
    if (serviceAnswers === 410) {
      const err = new Error('Gone');
      err.statusCode = 410;
      throw err;
    }
    pushed.push({ endpoint: target.endpoint, ...JSON.parse(payload) });
  };

  const key = await api().get('/api/push/key').set(staff.auth);
  assert.equal(key.body.publicKey, keys.publicKey);

  const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc123', keys: { p256dh: 'p-key', auth: 'a-key' } };
  const internal = await api().post('/api/push/subscribe').set(staff.auth).send({ ...subscription, endpoint: 'http://169.254.169.254/latest' });
  assert.equal(internal.status, 400);
  const lookalike = await api().post('/api/push/subscribe').set(staff.auth).send({ ...subscription, endpoint: 'https://fcm.googleapis.com.evil.test/x' });
  assert.equal(lookalike.status, 400);
  const otherGoogle = await api().post('/api/push/subscribe').set(staff.auth).send({ ...subscription, endpoint: 'https://storage.googleapis.com/x' });
  assert.equal(otherGoogle.status, 400);
  const longEndpoint = { ...subscription, endpoint: `https://wns2-bl2p.notify.windows.com/w/?token=${'B'.repeat(900)}` };
  const edge = await api().post('/api/push/subscribe').set(manager.auth).send(longEndpoint);
  assert.equal(edge.status, 201);
  const ok = await api().post('/api/push/subscribe').set(staff.auth).send(subscription);
  assert.equal(ok.status, 201);

  const shop = await makeStore(owner, { name: 'Push Shop' });
  await addMember(shop, staff, 'staff');
  await makeProduct(shop, { name: 'Paneer' }, [['PN-1', 2, 1], ['PN-2', 2, 3]]);
  await createNotifications(shop);
  assert.equal(pushed.length, 1); // one push for both batches, and the owner has no device
  assert.equal(pushed[0].title, 'Push Shop');
  assert.equal(pushed[0].url, '/notifications');
  assert.match(pushed[0].body, /^2 batches/);

  await createNotifications(shop);
  assert.equal(pushed.length, 1); // nothing new, nothing pushed

  // the same browser signed in as someone else moves to that person
  await api().post('/api/push/subscribe').set(manager.auth).send(subscription);
  const row = await PushSubscription.findOne({ where: { endpoint: subscription.endpoint } });
  assert.equal(row.userId, manager.user.id);
  assert.equal(await PushSubscription.count({ where: { endpoint: subscription.endpoint } }), 1);
  await api().post('/api/push/subscribe').set(staff.auth).send(subscription);

  // the browser dropped the subscription on its own, so the push service says 410
  serviceAnswers = 410;
  await makeProduct(shop, { name: 'Tofu' }, [['TF-1', 2, 1]]);
  await createNotifications(shop);
  assert.equal(await PushSubscription.count({ where: { userId: staff.user.id } }), 0);

  await api().post('/api/push/subscribe').set(staff.auth).send(subscription);
  const off = await api().post('/api/push/unsubscribe').set(staff.auth).send({ endpoint: subscription.endpoint });
  assert.equal(off.status, 204);
  assert.equal(await PushSubscription.count({ where: { userId: staff.user.id } }), 0);

  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  delete process.env.VAPID_SUBJECT;
  const noKey = await api().get('/api/push/key').set(staff.auth);
  assert.equal(noKey.body.publicKey, null);
});

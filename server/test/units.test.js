const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseDate, daysLeft, addDays } = require('../util/dates');
const { suggestDiscount } = require('../services/insights');
const { priceAndLoss } = require('../services/stock');

test('parseDate reads the formats shops actually use', () => {
  assert.equal(parseDate('2026-12-31'), '2026-12-31');
  assert.equal(parseDate('31/12/2026'), '2026-12-31');
  assert.equal(parseDate('5-1-2027'), '2027-01-05');
  assert.equal(parseDate('05.01.2027'), '2027-01-05');
  assert.equal(parseDate('02/2028'), '2028-02-29');
  assert.equal(parseDate('11/2027'), '2027-11-30');
});

test('parseDate rejects dates that do not exist', () => {
  assert.equal(parseDate('31/02/2026'), null);
  assert.equal(parseDate('13/2026'), null);
  assert.equal(parseDate('tomorrow'), null);
  assert.equal(parseDate(''), null);
});

test('daysLeft is negative after the date and 0 on the day', () => {
  assert.equal(daysLeft('2026-12-10', '2026-12-11'), -1);
  assert.equal(daysLeft('2026-12-11', '2026-12-11'), 0);
  assert.equal(daysLeft(addDays('2026-12-11', 30), '2026-12-11'), 30);
});

test('priceAndLoss', () => {
  const product = { costPrice: 40, sellPrice: 50 };
  assert.deepEqual(priceAndLoss('sold', 3, product), { unitPrice: 50, lossAmount: 0 });
  assert.deepEqual(priceAndLoss('discounted', 2, product, 20), { unitPrice: 40, lossAmount: 20 });
  assert.deepEqual(priceAndLoss('returned', 5, product), { unitPrice: 40, lossAmount: 0 });
  assert.deepEqual(priceAndLoss('discarded', 3, product), { unitPrice: 0, lossAmount: 120 });
});

test('suggestDiscount keeps the price above cost until the last 3 days', () => {
  const early = suggestDiscount({ daysLeft: 6, leftoverRatio: 0.8, costPrice: 45, sellPrice: 50 });
  assert.equal(early.percent, 10);
  assert.equal(early.cappedAtCost, true);
  assert.ok(early.newPrice >= 45);

  const late = suggestDiscount({ daysLeft: 1, leftoverRatio: 0.8, costPrice: 45, sellPrice: 50 });
  assert.equal(late.percent, 50);
});

test('suggestDiscount needs a selling price', () => {
  assert.equal(suggestDiscount({ daysLeft: 2, leftoverRatio: 1, costPrice: 10, sellPrice: null }), null);
});

test('whatsapp sends the template with one-line values', async () => {
  const whatsapp = require('../services/whatsapp');
  process.env.WHATSAPP_TOKEN = 'test-token';
  process.env.WHATSAPP_PHONE_ID = '12345';
  const realFetch = global.fetch;
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return new Response('{}', { status: 200 });
  };

  try {
    const result = await whatsapp.sendTemplate('919876543210', ['Corner\n  Shop', 3, 0, 'https://shop.test/']);
    assert.equal(result.sent, true);
    assert.match(request.url, /^https:\/\/graph\.facebook\.com\/v\d+\.0\/12345\/messages$/);
    assert.equal(request.options.headers.Authorization, 'Bearer test-token');
    const body = JSON.parse(request.options.body);
    assert.equal(body.to, '919876543210');
    assert.equal(body.template.name, 'expiry_alert');
    assert.deepEqual(body.template.components[0].parameters.map((p) => p.text), ['Corner Shop', '3', '0', 'https://shop.test/']);

    global.fetch = async () => new Response(JSON.stringify({ error: { message: 'Template name does not exist' } }), { status: 404 });
    await assert.rejects(whatsapp.sendTemplate('919876543210', ['a', 1, 1, 'b']), /Template name does not exist/);
  } finally {
    global.fetch = realFetch;
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_ID;
  }
});

test('mail goes through Brevo when its key is set', async () => {
  const mail = require('../services/mail');
  process.env.BREVO_API_KEY = 'test-key';
  process.env.BREVO_SENDER_EMAIL = 'alerts@shop.test';
  const realFetch = global.fetch;
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return new Response('{"messageId":"1"}', { status: 201 });
  };

  try {
    const result = await mail.sendMail({ to: 'owner@shop.test', subject: 'Stock check', text: 'hello' });
    assert.equal(result.sent, true);
    assert.equal(request.url, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(request.options.headers['api-key'], 'test-key');
    const body = JSON.parse(request.options.body);
    assert.deepEqual(body.sender, { email: 'alerts@shop.test', name: 'ExpiryGuard' });
    assert.deepEqual(body.to, [{ email: 'owner@shop.test' }]);
    assert.equal(body.subject, 'Stock check');
    assert.equal(body.textContent, 'hello');

    global.fetch = async () => new Response(JSON.stringify({ message: 'Key not found' }), { status: 401 });
    await assert.rejects(mail.sendMail({ to: 'owner@shop.test', subject: 'x', text: 'y' }), /Brevo said: Key not found/);
  } finally {
    global.fetch = realFetch;
    delete process.env.BREVO_API_KEY;
    delete process.env.BREVO_SENDER_EMAIL;
  }
});

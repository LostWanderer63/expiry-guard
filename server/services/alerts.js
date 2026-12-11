const cron = require('node-cron');
const { Op } = require('sequelize');
const { Store, User, StoreMember, Batch, Product, Notification } = require('../models');
const { toDateOnly, addDays } = require('../util/dates');
const { describeBatch } = require('./expiry');
const mail = require('./mail');
const whatsapp = require('./whatsapp');
const push = require('./push');

async function batchesNeedingAttention(store) {
  const today = toDateOnly();
  const batches = await Batch.findAll({
    where: {
      quantity: { [Op.gt]: 0 },
      expiryDate: { [Op.lte]: addDays(today, store.alertDays) },
    },
    include: [{ model: Product, as: 'product', where: { storeId: store.id } }],
    order: [['expiryDate', 'ASC']],
  });
  return batches.map((b) => describeBatch(b, b.product, store.alertDays, today));
}

function line(b) {
  let when;
  if (b.daysLeft < 0) when = `expired ${-b.daysLeft} day${b.daysLeft === -1 ? '' : 's'} ago`;
  else if (b.daysLeft === 0) when = 'expires today';
  else when = `expires in ${b.daysLeft} day${b.daysLeft === 1 ? '' : 's'}`;
  return `${b.productName} (batch ${b.batchNumber}, ${b.quantity} in stock): ${when}`;
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

// notifications are saved once, so they use the date instead of "in 3 days"
function noticeText(b) {
  const date = dateFormat.format(new Date(`${b.expiryDate}T00:00:00Z`));
  const verb = b.status === 'expired' ? 'expired on' : 'expires on';
  return `${b.productName}, batch ${b.batchNumber}: ${verb} ${date}`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function buildEmail(store, batches) {
  const expired = batches.filter((b) => b.status === 'expired');
  const soon = batches.filter((b) => b.status !== 'expired');
  const subject = `${store.name}: ${expired.length} expired, ${soon.length} expiring soon`;

  const section = (title, items) =>
    items.length ? `${title}\n${items.map((b) => `- ${line(b)}`).join('\n')}\n` : '';
  const text = [
    `Stock that needs attention at ${store.name} today.`,
    '',
    section('Take off the shelf:', expired),
    section(`Expiring within ${store.alertDays} days:`, soon),
    `Open ExpiryGuard to mark these as sold, discounted, returned or discarded: ${mail.appLink('/')}`,
  ].join('\n');

  const htmlSection = (title, items) =>
    items.length
      ? `<h3 style="margin:16px 0 4px">${title}</h3><ul>${items.map((b) => `<li>${escapeHtml(line(b))}</li>`).join('')}</ul>`
      : '';
  const html = `<div style="font-family:Arial,sans-serif;color:#18233A">
<p>Stock that needs attention at <b>${escapeHtml(store.name)}</b> today.</p>
${htmlSection('Take off the shelf', expired)}
${htmlSection(`Expiring within ${store.alertDays} days`, soon)}
<p><a href="${mail.appLink('/')}">Open ExpiryGuard</a> to mark these as sold, discounted, returned or discarded.</p></div>`;

  return { subject, text, html };
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 'es'}`;
}

async function emailDigest(store, owner, batches) {
  const to = store.alertEmail || owner.email;
  try {
    const result = await mail.sendMail({ to, ...buildEmail(store, batches) });
    if (!result.sent) return 'Email is not set up on the server (SMTP_HOST is empty), so the email was printed to the server log.';
    return `Emailed ${to}.`;
  } catch (err) {
    return `The email to ${to} failed: ${err.message}`;
  }
}

// the template has four slots: shop name, expiring count, expired count, app link
async function whatsappDigest(store, batches) {
  const expired = batches.filter((b) => b.status === 'expired').length;
  const soon = batches.length - expired;
  const to = `+${store.whatsappNumber}`;
  try {
    const result = await whatsapp.sendTemplate(store.whatsappNumber, [store.name, soon, expired, mail.appLink('/')]);
    if (!result.sent) return 'WhatsApp is not set up on the server (WHATSAPP_TOKEN is empty), so the message was printed to the server log.';
    return `Sent a WhatsApp message to ${to}.`;
  } catch (err) {
    return `The WhatsApp message to ${to} failed: ${err.message}`;
  }
}

// email to the owner (or the shop's alert address), and WhatsApp if the shop has a number.
// each one is tried even if the other fails
async function sendDigest(store, owner) {
  const batches = await batchesNeedingAttention(store);
  if (batches.length === 0) return { count: 0, message: 'Nothing needs attention today, so no alert was sent.' };

  const results = [await emailDigest(store, owner, batches)];
  if (store.whatsappNumber) results.push(await whatsappDigest(store, batches));
  return { count: batches.length, message: `Found ${plural(batches.length, 'batch')} to deal with. ${results.join(' ')}` };
}

// one push per person per run, however many batches are new
function pushMessage(store, messages) {
  const body = messages.length === 1 ? messages[0] : `${messages.length} batches are expiring or past their date. Tap to see them.`;
  return { title: store.name, body, url: '/notifications' };
}

// one notification per member per batch, once when it starts expiring and once
// when it passes its date. running this twice in a day doesn't create duplicates.
// new ones are also pushed to any phone or browser the person turned alerts on in
async function createNotifications(store) {
  const batches = await batchesNeedingAttention(store);
  const members = await StoreMember.findAll({ where: { storeId: store.id } });
  const newByUser = new Map();

  for (const batch of batches) {
    const kind = batch.status === 'expired' ? 'expired' : 'expiring';
    const message = noticeText(batch).slice(0, 255);
    for (const member of members) {
      const [, isNew] = await Notification.findOrCreate({
        where: { userId: member.userId, batchId: batch.id, kind },
        defaults: { storeId: store.id, message },
      });
      if (isNew) {
        const list = newByUser.get(member.userId) || [];
        list.push(message);
        newByUser.set(member.userId, list);
      }
    }
  }

  let created = 0;
  for (const [userId, messages] of newByUser) {
    created += messages.length;
    await push.sendToUser(userId, pushMessage(store, messages));
  }
  return created;
}

async function runDailyAlerts() {
  const stores = await Store.findAll({ include: [{ model: User, as: 'owner' }] });
  for (const store of stores) {
    try {
      await createNotifications(store);
      const result = await sendDigest(store, store.owner);
      if (result.count > 0) console.log(`[alerts] ${store.name}: ${result.message}`);
    } catch (err) {
      console.error(`[alerts] ${store.name}: ${err.message}`);
    }
  }
}

// notifications only, used when the server starts so nobody waits until 8am
async function refreshAllNotifications() {
  const stores = await Store.findAll();
  for (const store of stores) {
    await createNotifications(store);
  }
}

function startAlertScheduler() {
  const schedule = process.env.ALERT_CRON || '0 8 * * *';
  if (!cron.validate(schedule)) {
    console.warn(`[alerts] ALERT_CRON "${schedule}" is not a valid cron expression. Daily alerts are off.`);
    return;
  }
  const options = process.env.ALERT_TIMEZONE ? { timezone: process.env.ALERT_TIMEZONE } : {};
  cron.schedule(schedule, runDailyAlerts, options);
  console.log(`[alerts] Daily alerts scheduled (${schedule}${options.timezone ? `, ${options.timezone}` : ''})`);
}

module.exports = { sendDigest, createNotifications, runDailyAlerts, refreshAllNotifications, startAlertScheduler };

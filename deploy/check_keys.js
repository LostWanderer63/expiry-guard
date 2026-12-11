// Checks the Gemini, Brevo and WhatsApp settings in server/.env. Sends no email or message.
//   node deploy/check_keys.js
const path = require('path');
const { createRequire } = require('module');

const serverDir = path.join(__dirname, '..', 'server');
createRequire(path.join(serverDir, 'package.json'))('dotenv').config({ quiet: true, path: path.join(serverDir, '.env') });
const env = process.env;

async function getJson(url, headers) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function checkGemini() {
  if (!env.GEMINI_API_KEY) return 'not set (AI features off)';
  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const { ok, data } = await getJson('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
    'x-goog-api-key': env.GEMINI_API_KEY,
  });
  if (!ok) return `FAILED: ${data.error?.message || 'no answer'}`;
  const names = data.models.map((m) => m.name.replace('models/', ''));
  return names.includes(model) ? `OK (${model})` : `key OK, but model ${model} is not available. Pick another for GEMINI_MODEL`;
}

async function checkBrevo() {
  if (!env.BREVO_API_KEY) return env.SMTP_HOST ? 'not set (using SMTP)' : 'not set (emails are only printed in the log)';
  const headers = { 'api-key': env.BREVO_API_KEY, Accept: 'application/json' };
  const senders = await getJson('https://api.brevo.com/v3/senders', headers);
  if (senders.ok) {
    const sender = (senders.data.senders || []).find((s) => s.email === env.BREVO_SENDER_EMAIL);
    if (!sender) return `key OK, but ${env.BREVO_SENDER_EMAIL} is not a sender in Brevo. Add it under Senders`;
    return sender.active ? `OK (sending as ${sender.email})` : `key OK, but sender ${sender.email} is not verified yet`;
  }
  // a key that is only allowed to send can't list senders, but a wrong key gets "Key not found" instead
  if (/not authorized/i.test(senders.data.message || '')) {
    return `OK (key accepted. It can only send, so the sender address can't be checked from here)`;
  }
  return `FAILED: ${senders.data.message || senders.status}`;
}

async function checkWhatsapp() {
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_ID) return 'not set (messages are only printed in the log)';
  const version = env.WHATSAPP_API_VERSION || 'v23.0';
  const { ok, data } = await getJson(
    `https://graph.facebook.com/${version}/${env.WHATSAPP_PHONE_ID}?fields=display_phone_number,verified_name`,
    { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` }
  );
  if (!ok) return `FAILED: ${data.error?.message || 'no answer'}`;
  return `OK (${data.verified_name}, ${data.display_phone_number}, template "${env.WHATSAPP_TEMPLATE || 'expiry_alert'}")`;
}

async function main() {
  for (const [label, check] of [['Gemini', checkGemini], ['Brevo', checkBrevo], ['WhatsApp', checkWhatsapp]]) {
    const result = await check().catch((err) => `FAILED: ${err.message}`);
    console.log(`  ${label.padEnd(9)}${result}`);
  }
}

main();

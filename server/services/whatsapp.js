// WhatsApp alerts through Meta's WhatsApp Cloud API.
// A business can only start a chat with an approved template, so the daily
// alert is sent as the template named in WHATSAPP_TEMPLATE (see README).

// Meta keeps each API version for about two years
const API_VERSION = process.env.WHATSAPP_API_VERSION || 'v23.0';

function isEnabled() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
}

// whatsapp refuses template values with line breaks, tabs or runs of spaces
function oneLine(value) {
  return String(value).replace(/\s+/g, ' ').trim();
}

// to is digits with the country code. params fill {{1}}, {{2}}... in the template.
// without the env vars the message is printed instead
async function sendTemplate(to, params) {
  if (!isEnabled()) {
    if (process.env.NODE_ENV !== 'test') {
      console.log(`\n[whatsapp] not set up, so printing instead of messaging +${to}\n${params.join(' | ')}\n`);
    }
    return { sent: false };
  }

  const url = `https://graph.facebook.com/${API_VERSION}/${process.env.WHATSAPP_PHONE_ID}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: process.env.WHATSAPP_TEMPLATE || 'expiry_alert',
        language: { code: process.env.WHATSAPP_LANGUAGE || 'en' },
        components: [
          { type: 'body', parameters: params.map((value) => ({ type: 'text', text: oneLine(value) })) },
        ],
      },
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error?.message || `WhatsApp API answered ${res.status}`);
  }
  return { sent: true };
}

module.exports = { sendTemplate, isEnabled };

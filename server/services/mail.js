const nodemailer = require('nodemailer');

let transporter;
function getTransport() {
  if (!process.env.SMTP_HOST) return null;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
  }
  return transporter;
}

function isEnabled() {
  return Boolean(process.env.BREVO_API_KEY || process.env.SMTP_HOST);
}

// link to a page in the web app, e.g. appLink('/reset-password?token=...')
function appLink(path) {
  const base = (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');
  return base + path;
}

// Brevo's HTTP API. BREVO_API_KEY is an API key (xkeysib-...), not an SMTP key
async function sendWithBrevo({ to, subject, text, html }) {
  if (!process.env.BREVO_SENDER_EMAIL) {
    throw new Error('Set BREVO_SENDER_EMAIL to an address verified in Brevo.');
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { email: process.env.BREVO_SENDER_EMAIL, name: process.env.BREVO_SENDER_NAME || 'ExpiryGuard' },
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`Brevo said: ${data.message || res.status}`);
  }
}

// Brevo if its key is set, otherwise SMTP. With neither, the email is printed to the server log
async function sendMail({ to, subject, text, html }) {
  if (process.env.BREVO_API_KEY) {
    await sendWithBrevo({ to, subject, text, html });
    return { sent: true };
  }

  const transport = getTransport();
  if (!transport) {
    if (process.env.NODE_ENV !== 'test') {
      console.log(`\n[mail] SMTP not set up, so printing instead of emailing ${to}\n${subject}\n${text}\n`);
    }
    return { sent: false };
  }
  await transport.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    html,
  });
  return { sent: true };
}

module.exports = { sendMail, appLink, isEnabled };

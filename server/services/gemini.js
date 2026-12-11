const HttpError = require('../util/httpError');
const { isValidDateOnly } = require('../util/dates');

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function isEnabled() {
  return Boolean(process.env.GEMINI_API_KEY);
}

async function generate(parts, { json = false } = {}) {
  if (!isEnabled()) {
    throw new HttpError(503, 'AI features are off. Add GEMINI_API_KEY to server/.env to turn them on.');
  }
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

  let res;
  try {
    res = await fetch(`${API_BASE}/${model}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: json
          ? { responseMimeType: 'application/json', temperature: 0.1 }
          : { temperature: 0.4 },
      }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (err) {
    console.error('Gemini request failed:', err.message);
    throw new HttpError(502, 'Could not reach the AI service. Try again in a minute.');
  }

  if (!res.ok) {
    const body = await res.text();
    console.error(`Gemini returned ${res.status}:`, body.slice(0, 500));
    throw new HttpError(502, 'The AI service returned an error. Try again in a minute.');
  }

  const data = await res.json();
  return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
}

const LABEL_PROMPT = `You read product labels for a small shop's stock system.
Look at the photo and reply with JSON only, using exactly these keys:
- name: product name with brand and pack size, e.g. "Amul Taaza Toned Milk 500 ml"
- category: one short word or two, e.g. Dairy, Bakery, Medicine, Snacks, Beverages, Personal care, Household, Other
- batchNumber: the batch or lot number (often after "B.No", "Batch", "LOT" or "L")
- expiryDate: YYYY-MM-DD
- manufactureDate: YYYY-MM-DD
- mrp: the printed maximum retail price as a number, without currency symbols
- notes: anything the shop owner should double-check, in one short sentence

Rules:
- Use null for anything you can't read clearly. Don't guess.
- If only month and year of expiry are printed, use the last day of that month.
- If the label says "best before N months from manufacture", work out expiryDate from manufactureDate.
- Read dates printed as DD/MM/YY the way they're used in India and Europe unless the label clearly uses another format.`;

async function extractLabel(buffer, mimeType) {
  const text = await generate(
    [{ text: LABEL_PROMPT }, { inline_data: { mime_type: mimeType, data: buffer.toString('base64') } }],
    { json: true }
  );

  let raw;
  try {
    raw = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    throw new HttpError(502, "Couldn't read that label. Try a sharper photo with the dates in view.");
  }

  const clean = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const date = (v) => (isValidDateOnly(v) ? v : null);
  const mrp = Number(raw.mrp);

  return {
    name: clean(raw.name),
    category: clean(raw.category),
    batchNumber: clean(raw.batchNumber),
    expiryDate: date(raw.expiryDate),
    manufactureDate: date(raw.manufactureDate),
    mrp: Number.isFinite(mrp) && mrp > 0 ? mrp : null,
    notes: clean(raw.notes),
  };
}

async function planForToday(store, insights, dashboard) {
  const prompt = `You help the owner of a small ${store.type} shop decide what to do about stock that is close to expiry.
Prices are in ${store.currency}. "Expiring soon" means ${store.alertDays} days or fewer left.

Here is today's data as JSON:
${JSON.stringify({ dashboard, insights })}

Write 3 to 5 short actions for today as a plain bulleted list using "- ".
Each action names the product and batch and gives a concrete number (a discount, a quantity, an order size).
Put the action that saves the most money first. Don't invent products or numbers that aren't in the data.
No headings, no intro, no closing line.`;

  return generate([{ text: prompt }]);
}

module.exports = { isEnabled, extractLabel, planForToday };

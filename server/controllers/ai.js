const gemini = require('../services/gemini');
const HttpError = require('../util/httpError');

async function extractLabel(req, res) {
  if (!req.file) throw new HttpError(400, 'Choose a photo of the product label.');
  const label = await gemini.extractLabel(req.file.buffer, req.file.mimetype);
  res.json({ label });
}

module.exports = { extractLabel };

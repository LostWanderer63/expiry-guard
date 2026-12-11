const { parse } = require('csv-parse/sync');
const HttpError = require('./httpError');

// "Expiry Date", "expiry_date" and "EXPIRYDATE" all become "expirydate"
function simplifyHeader(name) {
  return String(name).toLowerCase().replace(/[^a-z]/g, '');
}

function readCsv(buffer) {
  try {
    return parse(buffer, {
      columns: (headers) => headers.map(simplifyHeader),
      skip_empty_lines: true,
      trim: true,
      bom: true,
    });
  } catch (err) {
    throw new HttpError(400, `Couldn't read that file as CSV. ${err.message}`);
  }
}

// first non-empty value out of a few possible column names
function column(row, ...names) {
  for (const name of names) {
    if (row[name] !== undefined && row[name] !== '') return row[name];
  }
  return '';
}

// "₹1,250.00" -> "1250.00"
function cleanNumber(text) {
  return String(text).replace(/[^\d.]/g, '');
}

module.exports = { readCsv, column, cleanNumber };

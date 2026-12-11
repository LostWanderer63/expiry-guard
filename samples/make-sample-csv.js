// Makes products.csv and sales.csv to try the app with, dates counted from today.
// Run it again for fresh dates:  node samples/make-sample-csv.js
const fs = require('fs');
const path = require('path');

const DAY = 24 * 60 * 60 * 1000;
function date(daysFromToday) {
  const d = new Date(Date.now() + daysFromToday * DAY);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

// name, category, cost, MRP, batch, quantity, expiry (days from today)
const batches = [
  ['Amul Taaza Toned Milk 500 ml', 'Dairy', 24, 29, 'TM-2391', 40, 2],
  ['Amul Taaza Toned Milk 500 ml', 'Dairy', 24, 29, 'TM-2402', 40, 6],
  ['Britannia Brown Bread 400 g', 'Bakery', 38, 50, 'BB-335', 20, 1],
  ['Britannia Brown Bread 400 g', 'Bakery', 38, 50, 'BB-341', 20, 5],
  ['Amul Masti Dahi 400 g', 'Dairy', 30, 38, 'DH-118', 30, 4],
  ['Chocolate Muffin', 'Bakery', 20, 35, 'MF-031', 30, 2],
  ['Real Orange Juice 1 L', 'Beverages', 95, 120, 'OJ-044', 20, 3],
  ['Fresh Paneer 200 g', 'Dairy', 70, 90, 'PN-077', 12, -1],
  ['Amul Cheese Slices 200 g', 'Dairy', 110, 140, 'CS-009', 8, -3],
  ['Farm Eggs (tray of 30)', 'Dairy', 165, 210, 'EG-012', 10, 9],
  ['Aashirvaad Atta 5 kg', 'Staples', 230, 285, 'AT-220', 15, 40],
  ['Maggi Masala Noodles 70 g', 'Packaged food', 12, 14, 'MG-5531', 120, 150],
  ['Tata Salt 1 kg', 'Staples', 24, 28, 'TS-901', 60, 400],
];

// product, units sold over the last two weeks (works out to a speed per day)
const sold = [
  ['Amul Taaza Toned Milk 500 ml', 21],
  ['Britannia Brown Bread 400 g', 14],
  ['Amul Masti Dahi 400 g', 7],
  ['Chocolate Muffin', 7],
  ['Real Orange Juice 1 L', 4],
  ['Farm Eggs (tray of 30)', 3],
  ['Aashirvaad Atta 5 kg', 4],
  ['Maggi Masala Noodles 70 g', 35],
  ['Tata Salt 1 kg', 9],
];

const products = ['Name,Category,Cost price,MRP,Batch,Quantity,Expiry'];
for (const [name, category, cost, mrp, batch, qty, days] of batches) {
  products.push(`${name},${category},${cost},${mrp},${batch},${qty},${date(days)}`);
}

// spread each product's units over the last 14 days, 1 to 3 at a time, one bill per row
const sales = ['Date,Product,Quantity,Bill'];
let bill = 1001;
for (const [name, total] of sold) {
  let left = total;
  let day = 14;
  while (left > 0) {
    const qty = Math.min(left, 1 + ((left + day) % 3));
    sales.push(`${date(-day)},${name},${qty},B-${bill++}`);
    left -= qty;
    day = day > 1 ? day - 1 : 14;
  }
}

fs.writeFileSync(path.join(__dirname, 'products.csv'), products.join('\n') + '\n');
fs.writeFileSync(path.join(__dirname, 'sales.csv'), sales.join('\n') + '\n');
console.log(`products.csv: ${batches.length} batches, sales.csv: ${sales.length - 1} sales (dates from ${date(-14)} to ${date(-1)})`);

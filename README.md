# ExpiryGuard

Expiry tracking for small grocery shops and pharmacies. Stock goes in as batches with expiry dates, and the app shows what's expiring, what probably won't sell in time, and what discount to put on it.

Live: https://expiryguard.3-25-152-249.sslip.io

![Today page](docs/screenshots/today.jpg)

## Features

- Products with batches, each batch has its own quantity and expiry date
- Today page: past date, expiring soon, fine
- Selling always takes stock from the batch that expires first
- Discount suggestions and leftover prediction worked out from the shop's own sales
- Import products and sales from CSV (with a "check file" dry run)
- Barcode scanning with the phone camera or a USB scanner
- Label photo scan that fills in name, batch, expiry and MRP (Gemini)
- Loss reports with CSV export
- Staff accounts with roles: owner, manager, staff
- Daily alerts by email, WhatsApp and browser push notifications

## Tech stack

React (Vite), Node.js, Express, MySQL with Sequelize, JWT auth. Tests use node:test and supertest.

## Running locally

You need Node 20+ and MySQL 8.

```bash
git clone https://github.com/LostWanderer63/expiry-guard.git
cd expiry-guard/server
npm install
cp .env.example .env
```

In `.env` set at least:

- `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- `DB_SOCKET`: MySQL's socket file, e.g. `/tmp/mysql.sock` on a Mac. MySQL 8 wants a secure connection and the socket is the simplest way.
- `JWT_SECRET`: any long random string

Then start the API:

```bash
npm run seed   # optional, adds demo data
npm run dev    # http://localhost:5050
```

The database and tables are created on first start.

And the frontend in another terminal:

```bash
cd client
npm install
npm run dev    # http://localhost:5173
```

Demo login after seeding: `demo@expiryguard.local` / `demo12345`

The rest of `.env` is optional. Without an email setup, emails are printed in the server console instead. `GEMINI_API_KEY` turns on the label scan and daily plan. WhatsApp and push alerts need their own keys, the comments in `.env.example` explain each one.

## How to use

1. **Sign up** with your name, email, password and shop name. The shop is created with you as its owner.
2. **Add stock.** On **Add stock**, type the product in, scan its barcode (phone camera or USB scanner), or take a photo of the label to fill in name, batch, expiry and MRP (needs `GEMINI_API_KEY`). Or upload a products CSV on **Import** (see [Sample data](#sample-data)).
3. **Import past sales** on **Import** → Sales. The app works out how fast each product sells from these, which is what the discount suggestions and leftover prediction are based on.
4. **Open Today.** Batches are split into past date, expiring soon and fine. Expiring batches show how many units probably won't sell in time and a suggested discount. Each batch can be marked as sold, sold at a discount, returned to supplier or discarded. "Get a plan for today" asks Gemini for a short to-do list.
5. **Sell** by searching or scanning the product and entering the quantity. Stock comes out of the batch that expires first.
6. **Reports** show what happened to stock in a date range: takings, discounts and what was thrown away, by month and by product. "Download CSV" exports it.
7. **Alerts.** In **Shops and team**, the owner sets the email and WhatsApp number for daily alerts and how many days of warning you want. Browser push is turned on in **Notifications**.
8. **Team.** The owner invites people by email from **Shops and team** as manager or staff. Managers can also import, see reports and edit products. Staff can add stock, sell and mark batches.

## Sample data

The [samples](samples/) folder has two CSV files to try the app with:

- `products.csv`: 13 batches of grocery items, a few already past their date, some expiring this week, some fine
- `sales.csv`: 54 sales over the last 14 days

The dates are counted from the day the files were made, so make fresh ones first:

```bash
node samples/make-sample-csv.js
```

Then in the app go to **Import**, upload `products.csv`, press "Check file" to see what will happen (nothing is saved yet), then "Import". Do the same with `sales.csv`. Products have to be imported before sales. Importing the same file twice doesn't add anything again: sales already imported are skipped, and batches already in stock are refused.

Columns the import understands:

| File | Columns |
| --- | --- |
| Products | Name, Category, Barcode, Cost price, MRP, Batch, Quantity, Expiry |
| Sales | Date, Bill, Product (or Barcode), Quantity |

Dates are written like `31/12/2026`. In products, Barcode, Category, Cost price and MRP can be left out. In sales, Bill can be left out. The Import page also has a "Download a sample file" link for each type.

## Tests

```bash
cd server
npm test
```

They run on an in-memory SQLite database with the real migrations, so MySQL isn't needed. GitHub Actions runs them on every push.

## Project structure

```
client/          React app
  src/pages/     one file per screen
server/
  routes/        API routes
  controllers/   request handlers
  services/      selling, alerts, predictions, email, WhatsApp, push, Gemini
  models/        Sequelize models
  migrations/    database changes
  test/
deploy/          server config and helper scripts
samples/         CSV files to try the import with
```

## Main API routes

All routes are under `/api`. Everything except sign up, login and password reset needs a `Bearer` token.

| Method | Route | What it does |
| --- | --- | --- |
| POST | `/auth/register`, `/auth/login` | sign up, log in |
| POST | `/auth/logout` | log out on every device |
| GET, POST | `/stores` | list or add shops |
| GET | `/stores/:id/dashboard` | what needs attention today |
| GET | `/stores/:id/insights` | leftover prediction and discount suggestions |
| POST | `/stores/:id/stock` | add a batch |
| POST | `/stores/:id/sales` | record a sale |
| POST | `/stores/:id/import/products`, `/stores/:id/import/sales` | CSV import |
| POST | `/batches/:id/actions` | record sold, discounted, returned or discarded |
| GET | `/stores/:id/reports` | loss report |

## Deployment

The live version runs on an AWS EC2 instance: MySQL on the same machine, the API under PM2, and Caddy in front for HTTPS. The React app is built locally and served by Express. Migrations run when the server starts.

## Screenshots

| Sell | Reports |
| --- | --- |
| ![Sell screen](docs/screenshots/sell.jpg) | ![Reports](docs/screenshots/reports.jpg) |

## To do

- Discounts in the sales CSV import

## Author

GitHub: [LostWanderer63](https://github.com/LostWanderer63)

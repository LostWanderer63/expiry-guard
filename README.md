# ExpiryGuard

Expiry tracker for small grocery shops, supermarkets and pharmacies.

Each delivery goes in as a batch (product, batch number, quantity, expiry date). The Today page shows what's past its date and what's about to expire, suggests discounts for stock that won't sell in time, and a daily email goes out with the same list. Sales, discounts, returns and write-offs are recorded against batches, and the reports show what expiry is costing.

Stack: React (Vite), Express, MySQL with Sequelize, JWT auth, Gemini for label scanning.

Live: https://expiryguard.3-25-152-249.sslip.io (sign up to try it)

![Today page](docs/screenshots/today.jpg)

| Sell | Reports |
| --- | --- |
| ![Sell screen](docs/screenshots/sell.jpg) | ![Reports](docs/screenshots/reports.jpg) |

## Features

- products and batches, each batch with its own qty and expiry
- days left on every batch (red = past date, yellow = expiring soon, green = fine)
- Sell screen: scan or pick a product, stock comes off the batch that expires first
- sales CSV import from billing software, safe to upload the same file twice
- product CSV import for adding lots of stock at once
- barcode scanning with a USB scanner or the phone camera
- record sold / discounted / returned / discarded, partial quantities allowed
- in-app notifications for everyone on the team, plus a daily email to the owner
- daily WhatsApp message to the shop's number
- phone and browser alerts (web push), even when the app is closed
- staff logins with roles (owner, manager, staff) and invite links
- forgot password by email
- loss reports by month, action and product, CSV export, print or save as PDF
- multiple shops per account
- label photo scan fills in name, batch, expiry and MRP (needs Gemini key)
- leftover prediction, discount suggestions, products that keep getting thrown away

The prediction stuff doesn't use AI, it's worked out from the shop's own sales. Sales speed is units sold in the last 30 days divided by days of history (min 7). Batches are taken oldest first, and if one can't sell out by its date at that speed the leftover is shown. Discounts go 10% a week out, 15% under a week, 25% under 3 days, 40% on the last day, +10 if more than half the batch would be left. Price stays above cost until the last 3 days. Predictions are only as good as the sales data, which is why the Sell screen and sales import exist.

Losses: discounted = the markdown, discarded = cost price, sold and returned = nothing. Prices get copied onto each record so changing a price later doesn't change old reports.

## Project layout

```
client/              React app (Vite)
  src/pages/         one file per screen
  src/components/    camera scanner, label scanner, push toggle, layout
  public/sw.js       service worker for push alerts
server/
  routes/index.js    every API route
  controllers/       request handlers
  services/          selling oldest-first, alerts, insights, mail, WhatsApp, push, Gemini
  models/            Sequelize models
  migrations/        table changes, run on start
  scripts/           seed and migrate
  test/              node:test + supertest on in-memory SQLite
deploy/              Nginx config and scripts for the live server
```

## Roles

| | Staff | Manager | Owner |
| --- | --- | --- | --- |
| Today page, Sell, Add stock, record sales and write-offs | yes | yes | yes |
| Edit or delete products and batches | | yes | yes |
| Reports, CSV imports, Gemini plan, send alert now | | yes | yes |
| Shop settings, team, delete shop | | | yes |

The owner invites people from Shops and team. The invite is emailed, and the link is also shown on screen so it can be sent on WhatsApp if email isn't set up. Links expire after 7 days. The person has to sign in with the email the invite was sent to.

## Setup

Needs Node 20+ and MySQL 8.

```bash
git clone https://github.com/LostWanderer63/expiry-guard.git
cd expiry-guard/server
npm install
cp .env.example .env
```

Fill in `DB_USER`, `DB_PASSWORD` and `JWT_SECRET` in `.env`. MySQL 8 only accepts logins over a secure connection, so also set `DB_SOCKET` to MySQL's socket file (`/tmp/mysql.sock` on a Mac, `/var/lib/mysql/mysql.sock` on Linux), or `DB_SSL_CA` to the certificate bundle when using RDS. To make a secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

The database gets created on first start and migrations run automatically.

```bash
npm run seed   # demo data, optional
npm run dev    # localhost:5050
```

Then in another terminal:

```bash
cd client
npm install
npm run dev    # localhost:5173
```

Demo logins after seeding (password `demo12345` for both):

- `demo@expiryguard.local`, owner of a grocery shop and a pharmacy
- `staff@expiryguard.local`, staff at the grocery shop

Other `.env` settings:

- `APP_URL` is where the web app lives, used in email links. Default `http://localhost:5173`.
- `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` to send email through Brevo's API. The sender address must be verified in Brevo.
- Or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` to send over SMTP. With neither, emails (digest, reset links, invites) are printed in the server log, which is handy in development.
- `GEMINI_API_KEY` turns on label scanning and the daily plan. Model is `gemini-2.5-flash` unless you set `GEMINI_MODEL`.
- `ALERT_CRON` and `ALERT_TIMEZONE` for when the daily digest and notifications go out (default 8am). Notifications are also checked when the server starts.
- `WHATSAPP_*` and `VAPID_*` for WhatsApp and phone alerts, see below. Both are optional.

## WhatsApp alerts

Sent through Meta's WhatsApp Cloud API, once a day with the email, to the number on the shop's settings. "Send today's alert now" sends it too. Without the env vars the message is printed in the server log.

WhatsApp only lets a business start a chat with a pre-approved template, so:

1. In [Meta for Developers](https://developers.facebook.com/) create an app and add the WhatsApp product. Meta gives you a test number to start with.
2. Copy the phone number ID into `WHATSAPP_PHONE_ID` and an access token into `WHATSAPP_TOKEN`. The token on the getting started page lasts 24 hours; for real use make a permanent one with a system user in Business Settings.
3. In WhatsApp Manager create a template named `expiry_alert`, category Utility, language English, with this body (WhatsApp doesn't allow a placeholder at the very start or end):

   ```
   Stock check for {{1}}: {{2}} expiring soon, {{3}} past their date. Open {{4}} to sort them out.
   ```

   {{1}} is the shop name, {{2}} and {{3}} are counts, {{4}} is `APP_URL`. Use another name or language with `WHATSAPP_TEMPLATE` / `WHATSAPP_LANGUAGE`.
4. While using the test number, add your own phone as a test recipient in the Meta dashboard.
5. Owners put the number on Shops and team, with the country code (`+91 98765 43210`).

Meta charges per message after the free allowance, which is why "send now" is limited to 10 an hour.

## Phone and browser alerts

Web push. When the daily check finds new expiring or expired batches, everyone on the team who turned alerts on gets one alert per shop. Tapping it opens Notifications.

1. Make keys once: `cd server && npx web-push generate-vapid-keys`
2. Put them in `.env` as `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`, and set `VAPID_SUBJECT` to `mailto:` plus your email.
3. Restart. Each person turns alerts on per device from the Notifications page.

Notes:

- needs HTTPS (localhost is fine for development)
- Android Chrome, desktop Chrome, Edge and Firefox work in a normal tab. On iPhone (iOS 16.4+) the app has to be added to the Home Screen first and opened from there
- signing out or resetting the password turns alerts off on every device
- the service worker is `client/public/sw.js`. It only shows alerts, nothing is cached offline
- don't change the keys once people have turned alerts on, or they'll have to turn them on again

## CSV imports

From Excel use File > Save As > CSV. Column names are matched loosely ("Expiry Date", "expiry_date" and "Expiry" all work). Dates can be `31/12/2026`, `2026-12-31`, or `12/2026` for medicines (means the last day of that month). Sample files are on the Import page.

- **Sales:** date, product name or barcode, quantity, and bill number if there is one. Each row is sold from the batch that expires first, skipping batches already past their date. Rows that were imported before are skipped, so overlapping exports are fine.
- **Products:** name, category, barcode, cost price, MRP, batch, quantity, expiry. A row for a product that already exists adds a new batch to it.

"Check file" runs the whole import and then rolls it back, so you see exactly what would happen. Rows with problems are listed and left out, the rest go in when you press Import. Imports for one shop run one at a time, so two uploads of the same file at the same moment still only count once.

## Database changes

Tables are created by migrations in `server/migrations`, not by `sync()`. They run on server start. To run them by hand:

```bash
npm run migrate        # apply new ones
npm run migrate:undo   # roll back the last one
```

To change a table, add a new numbered file (e.g. `003-add-supplier.js`) with `up` and `down`, and update the model to match. Never edit a migration that has already run on a live database.

## Tests

```bash
cd server
npm test
```

Tests run against an in-memory SQLite database with the real migrations, so they don't need MySQL. They cover the money and discount maths, date parsing, roles, selling oldest-first, both CSV imports, password reset, invites, notifications, WhatsApp numbers, push subscriptions and the login rate limit. GitHub Actions runs them, plus a client build, on every push (`.github/workflows/test.yml`).

## API

Everything except register, login, forgot/reset password and viewing an invite needs `Authorization: Bearer <token>`. The token holds the account's `tokenVersion`; signing out or resetting the password raises it, so every older token stops working on every device.

| Method | Path | |
| --- | --- | --- |
| POST | `/api/auth/register` | sign up (send `storeName` to create first shop) |
| POST | `/api/auth/login` | get token |
| POST | `/api/auth/forgot-password` | email a reset link |
| POST | `/api/auth/reset-password` | set new password with the token from the link |
| GET | `/api/auth/me` | current user |
| POST | `/api/auth/logout` | sign out on every device (old tokens stop working) |
| GET | `/api/invites/:token` | invite details, no sign in needed |
| POST | `/api/invites/accept` | join the shop |
| GET | `/api/notifications` | latest notifications |
| GET | `/api/notifications/unread-count` | for the badge |
| POST | `/api/notifications/read-all`, `/api/notifications/:id/read` | mark read |
| GET | `/api/push/key` | public key for push, `null` if push isn't set up |
| POST | `/api/push/subscribe` | save this browser's push subscription (`subscription.toJSON()`) |
| POST | `/api/push/unsubscribe` | remove it (`endpoint`) |
| GET, POST | `/api/stores` | list / add shops (list includes your role in each) |
| GET, PATCH, DELETE | `/api/stores/:id` | one shop (delete removes everything in it) |
| GET | `/api/stores/:id/team` | members and pending invites |
| POST | `/api/stores/:id/team/invites` | invite someone |
| DELETE | `/api/stores/:id/team/invites/:inviteId` | cancel an invite |
| PATCH, DELETE | `/api/stores/:id/team/:userId` | change role / remove |
| GET | `/api/stores/:id/dashboard` | counts, value at risk, batches to deal with |
| GET | `/api/stores/:id/insights` | leftover prediction, discounts, repeat losses |
| POST | `/api/stores/:id/insights/advice` | Gemini plan |
| GET | `/api/stores/:id/reports?from&to[&format=csv]` | loss report |
| POST | `/api/stores/:id/alerts/send` | send email and WhatsApp digest now |
| GET, POST | `/api/stores/:id/products` | list (`q`, `status`, `barcode`) / add |
| POST | `/api/stores/:id/stock` | add batch, creates product if new |
| POST | `/api/stores/:id/sales` | quick sale (`productId` or `barcode`, `quantity`) |
| POST | `/api/stores/:id/import/sales?preview=1` | sales CSV (multipart `file`) |
| POST | `/api/stores/:id/import/products?preview=1` | products CSV (multipart `file`) |
| GET, PATCH, DELETE | `/api/products/:id` | product with batches + history |
| POST | `/api/products/:id/batches` | add batch |
| PATCH, DELETE | `/api/batches/:id` | edit batch, delete only if nothing recorded |
| POST | `/api/batches/:id/actions` | record sold/discounted/returned/discarded |
| POST | `/api/ai/extract-label` | read label photo (multipart `image`) |

Rate limits: 10 failed logins per 15 minutes per IP, 10 sign ups or reset emails per hour, 10 "send alert now" per hour, 60 AI calls per hour. Helmet sets the usual security headers.

## Deploy

The live copy runs on one small EC2 instance (Amazon Linux 2023, 1 GB RAM) that also hosts other apps:

- MySQL 8.4 on the same instance, listening on 127.0.0.1 only. The app connects through the socket (`DB_SOCKET=/var/lib/mysql/mysql.sock`).
- The API under PM2 (`server/ecosystem.config.js`) on port 5050. It also serves the built React app.
- Caddy in Docker in front of it for HTTPS. Caddy gets and renews the Let's Encrypt certificate by itself:

  ```
  expiryguard.example.com {
  	encode gzip
  	reverse_proxy host.docker.internal:5050
  }
  ```

- The client is built on a laptop and copied up, because a Vite build can run a 1 GB server out of memory.

First time on the server:

```bash
sudo mysql -e "CREATE DATABASE expiryguard;
  CREATE USER 'expiryguard'@'localhost' IDENTIFIED BY 'a-long-password';
  GRANT ALL PRIVILEGES ON expiryguard.* TO 'expiryguard'@'localhost';"
git clone https://github.com/LostWanderer63/expiry-guard.git ~/expiryguard
cd ~/expiryguard/server && npm ci --omit=dev
cp .env.example .env   # DB_*, DB_SOCKET, JWT_SECRET, APP_URL=https://your-domain, keys
pm2 start ecosystem.config.js && pm2 save && pm2 startup
```

Then build the client and copy it up as in "Updating" below. Migrations run when the app starts.

Updating, from your laptop:

```bash
cd client && npm run build && cd ..
rsync -az --exclude node_modules --exclude .env server deploy ec2-user@SERVER:expiryguard/
rsync -az --delete client/dist ec2-user@SERVER:expiryguard/client/
ssh ec2-user@SERVER 'cd expiryguard/server && npm ci --omit=dev && pm2 reload expiryguard'
```

Other setups: with Nginx instead of Caddy, `deploy/nginx.conf` does the same job (use certbot for HTTPS). With RDS instead of local MySQL, set `DB_SSL_CA` to the RDS certificate bundle instead of `DB_SOCKET`.

HTTPS matters here: browsers only allow the camera barcode scanner and phone alerts on https. Only run one PM2 instance, the alert cron runs inside the app so two would send every email twice. Open only ports 22, 80 and 443 in the security group.

### Changing keys

Run these from your own machine. They ask for each value at a hidden prompt, so keys never end up in chat, shell history or the screen. Both take `EG_SSH_KEY` and `EG_SERVER` if your key file or server is different.

```bash
# new key replaces the old one in every .env that uses it (also another app on the same server that shares the keys), then restarts
deploy/rotate-key.sh GEMINI_API_KEY BREVO_API_KEY

# set ExpiryGuard settings on the server, e.g. WhatsApp
deploy/set-server-env.sh WHATSAPP_TOKEN WHATSAPP_PHONE_ID

# check the Gemini, Brevo and WhatsApp settings without sending anything
node deploy/check_keys.js
```

## TODO

- discounts in the sales CSV (imported sales are recorded at the normal selling price)

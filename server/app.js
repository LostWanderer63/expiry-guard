const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const apiRoutes = require('./routes');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1); // behind Nginx in production, so rate limits see the real IP

// security headers. blob: is for the label photo preview. upgrade-insecure-requests
// is off so the app still loads over plain http before HTTPS is set up
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        'img-src': ["'self'", 'data:', 'blob:'],
        'upgrade-insecure-requests': null,
      },
    },
  })
);

// only needed if the client is hosted elsewhere
if (process.env.CLIENT_ORIGIN) {
  app.use(cors({ origin: process.env.CLIENT_ORIGIN.split(',').map((o) => o.trim()) }));
}

app.use(express.json({ limit: '1mb' }));
// express 5 leaves req.body undefined when a request has no JSON body
app.use((req, res, next) => {
  if (req.body === undefined) req.body = {};
  next();
});

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api', apiRoutes);
app.use('/api', (req, res) => res.status(404).json({ message: 'No such API route.' }));

const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use(errorHandler);

module.exports = app;

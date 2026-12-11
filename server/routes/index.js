const express = require('express');
const multer = require('multer');
const { requireAuth } = require('../middleware/auth');
const { loadStore, loadProduct, loadBatch, requireRole } = require('../middleware/access');
const { loginLimiter, emailLimiter, alertLimiter, aiLimiter } = require('../middleware/rateLimit');
const HttpError = require('../util/httpError');
const auth = require('../controllers/auth');
const stores = require('../controllers/stores');
const team = require('../controllers/team');
const products = require('../controllers/products');
const batches = require('../controllers/batches');
const sales = require('../controllers/sales');
const imports = require('../controllers/imports');
const dashboard = require('../controllers/dashboard');
const reports = require('../controllers/reports');
const insights = require('../controllers/insights');
const notifications = require('../controllers/notifications');
const push = require('../controllers/push');
const ai = require('../controllers/ai');

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new HttpError(400, 'Upload a photo (JPG, PNG or WebP).'));
  },
});

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.originalname.toLowerCase().endsWith('.csv')) cb(null, true);
    else cb(new HttpError(400, 'Upload a .csv file. In Excel use File > Save As > CSV.'));
  },
});

const manager = requireRole('manager');
const owner = requireRole('owner');

const router = express.Router();

// no sign in needed
router.post('/auth/register', emailLimiter, auth.register);
router.post('/auth/login', loginLimiter, auth.login);
router.post('/auth/forgot-password', emailLimiter, auth.forgotPassword);
router.post('/auth/reset-password', loginLimiter, auth.resetPassword);
router.get('/invites/:token', team.showInvite);

router.use(requireAuth);

router.get('/auth/me', auth.me);
router.post('/auth/logout', auth.logout);
router.post('/invites/accept', team.acceptInvite);

router.get('/notifications', notifications.list);
router.get('/notifications/unread-count', notifications.unreadCount);
router.post('/notifications/read-all', notifications.markAllRead);
router.post('/notifications/:id/read', notifications.markRead);

router.get('/push/key', push.key);
router.post('/push/subscribe', push.subscribe);
router.post('/push/unsubscribe', push.unsubscribe);

router.get('/stores', stores.list);
router.post('/stores', stores.create);
router.get('/stores/:storeId', loadStore, stores.get);
router.patch('/stores/:storeId', loadStore, owner, stores.update);
router.delete('/stores/:storeId', loadStore, owner, stores.remove);
router.post('/stores/:storeId/alerts/send', loadStore, manager, alertLimiter, stores.sendAlertNow);

router.get('/stores/:storeId/team', loadStore, owner, team.list);
router.post('/stores/:storeId/team/invites', loadStore, owner, emailLimiter, team.invite);
router.delete('/stores/:storeId/team/invites/:inviteId', loadStore, owner, team.cancelInvite);
router.patch('/stores/:storeId/team/:userId', loadStore, owner, team.updateMember);
router.delete('/stores/:storeId/team/:userId', loadStore, owner, team.removeMember);

router.get('/stores/:storeId/dashboard', loadStore, dashboard.get);
router.get('/stores/:storeId/insights', loadStore, insights.get);
router.post('/stores/:storeId/insights/advice', loadStore, manager, aiLimiter, insights.advice);
router.get('/stores/:storeId/reports', loadStore, manager, reports.get);

router.get('/stores/:storeId/products', loadStore, products.list);
router.post('/stores/:storeId/products', loadStore, manager, products.create);
router.post('/stores/:storeId/stock', loadStore, products.addStock);
router.post('/stores/:storeId/sales', loadStore, sales.quickSale);

router.post('/stores/:storeId/import/products', loadStore, manager, csvUpload.single('file'), imports.importProducts);
router.post('/stores/:storeId/import/sales', loadStore, manager, csvUpload.single('file'), imports.importSales);

router.get('/products/:productId', loadProduct, products.get);
router.patch('/products/:productId', loadProduct, manager, products.update);
router.delete('/products/:productId', loadProduct, manager, products.remove);
router.post('/products/:productId/batches', loadProduct, products.addBatch);

router.patch('/batches/:batchId', loadBatch, manager, batches.update);
router.delete('/batches/:batchId', loadBatch, manager, batches.remove);
router.post('/batches/:batchId/actions', loadBatch, batches.recordAction);

router.post('/ai/extract-label', aiLimiter, photoUpload.single('image'), ai.extractLabel);

module.exports = router;

require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const prisma = require('./db');
const { setupCronJobs } = require('./cron');
const { ensureProductionConfig, isOriginAllowed } = require('./config');

const authRoutes = require('./routes/auth');
const catalogRoutes = require('./routes/catalog');
const ordersRoutes = require('./routes/orders');
const managerRoutes = require('./routes/manager');
const syncRoutes = require('./routes/sync');
const addressesRoutes = require('./routes/addresses');
const templatesRoutes = require('./routes/templates');
const uploadRoutes = require('./routes/upload');
const maxWebhookRoutes = require('./routes/maxWebhook');
const oneCRoutes = require('./routes/oneC');

const app = express();

ensureProductionConfig();

app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS || 1));

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  frameguard: false
}));

app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self' https://st.max.ru",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    "connect-src 'self' https://max.ru https://*.max.ru",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self' https://max.ru https://*.max.ru"
  ].join('; '));
  next();
});

app.use(cors({
  origin(origin, callback) {
    if (isOriginAllowed(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS']
}));

const oneCLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.ONE_C_RATE_LIMIT_PER_MINUTE || 120),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Слишком много запросов к интерфейсу 1С' }
});
app.use('/api/1c', oneCLimiter, oneCRoutes);

app.use(express.json({ limit: '1mb' }));
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use('/api/max', maxWebhookRoutes);

const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/api/manager/auth/login' || req.path.startsWith('/api/auth'),
  message: { error: 'Слишком много запросов, попробуйте позже' }
});
app.use(limiter);

const uploadLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  message: { error: 'Слишком много загрузок, попробуйте позже' }
});
app.use('/api/manager/upload', uploadLimiter);

const managerLoginLimiter = rateLimit({
  windowMs: Number(process.env.MANAGER_LOGIN_WINDOW_MS || 15 * 60 * 1000),
  max: Number(process.env.MANAGER_LOGIN_MAX_ATTEMPTS || 5),
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: 'Слишком много попыток входа. Попробуйте через 15 минут' }
});
app.use('/api/manager/auth/login', managerLoginLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/manager', managerRoutes);
app.use('/api/sync', syncRoutes);
app.use('/api/addresses', addressesRoutes);
app.use('/api/templates', templatesRoutes);
app.use('/api/manager/upload', uploadRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

const miniappDist = path.resolve(__dirname, '../../miniapp/dist');
const dashboardDist = path.resolve(__dirname, '../../dashboard/dist');
const dashboardIndex = path.join(dashboardDist, 'index.html');
const miniappIndex = path.join(miniappDist, 'index.html');

if (fs.existsSync(dashboardDist)) {
  app.use('/manager', express.static(dashboardDist));
  app.get('/manager/*', (req, res) => res.sendFile(dashboardIndex));
}

if (fs.existsSync(miniappDist)) {
  app.use(express.static(miniappDist));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.sendFile(miniappIndex);
  });
}

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
app.listen(PORT, HOST, () => {
  console.log(`Backend running on ${HOST}:${PORT}`);
  setupCronJobs();
});

process.on('SIGINT', async () => {
  await prisma.$disconnect();
  process.exit(0);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});

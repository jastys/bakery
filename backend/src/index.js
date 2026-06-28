require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');
const { setupCronJobs } = require('./cron');

const authRoutes = require('./routes/auth');
const catalogRoutes = require('./routes/catalog');
const ordersRoutes = require('./routes/orders');
const promotionsRoutes = require('./routes/promotions');
const managerRoutes = require('./routes/manager');
const syncRoutes = require('./routes/sync');

const prisma = new PrismaClient();
const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/promotions', promotionsRoutes);
app.use('/api/manager', managerRoutes);
app.use('/api/sync', syncRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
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

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
  setupCronJobs();
});

process.on('SIGINT', async () => {
  await prisma.$disconnect();
  process.exit(0);
});

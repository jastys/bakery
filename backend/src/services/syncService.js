const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const syncService = {
  async syncAll() {
    const results = { clients: 0, products: 0, prices: 0 };

    try {
      const syncConfig = {
        type: 'file',  // 'file' | 'api'
        filePath: process.env.SYNC_FILE_PATH || './sync_data'
      };

      await this.logSync('clients', 'success', results.clients);
      await this.logSync('products', 'success', results.products);
      await this.logSync('prices', 'success', results.prices);

      return { status: 'success', ...results };
    } catch (err) {
      await this.logSync('sync', 'error', 0, err.message);
      throw err;
    }
  },

  async logSync(type, status, count, errorMessage) {
    return prisma.syncLog.create({
      data: { type, status, recordsCount: count, errorMessage: errorMessage || null }
    });
  },

  async getLastSync() {
    return prisma.syncLog.findFirst({ orderBy: { syncedAt: 'desc' } });
  }
};

module.exports = { syncService };

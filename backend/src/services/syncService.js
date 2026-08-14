const prisma = require('../db');

const syncService = {
  isConfigured() {
    return false;
  },

  async syncAll() {
    return {
      status: 'manual_required',
      message: 'Автоматическая синхронизация с 1С не настроена. Используйте проверенный импорт номенклатуры и цен из файлов.'
    };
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

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "barcode" TEXT;
ALTER TABLE "Product" ADD COLUMN "fullName" TEXT;
ALTER TABLE "Product" ADD COLUMN "packageType" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Client" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "externalId" TEXT,
    "name" TEXT NOT NULL,
    "inn" TEXT,
    "maxUserId" TEXT,
    "managerId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "description" TEXT,
    "isTemplate" BOOLEAN NOT NULL DEFAULT false,
    "loyaltyPoints" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Client_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "Manager" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Client" ("createdAt", "description", "externalId", "id", "inn", "loyaltyPoints", "managerId", "maxUserId", "name", "status") SELECT "createdAt", "description", "externalId", "id", "inn", "loyaltyPoints", "managerId", "maxUserId", "name", "status" FROM "Client";
DROP TABLE "Client";
ALTER TABLE "new_Client" RENAME TO "Client";
CREATE UNIQUE INDEX "Client_externalId_key" ON "Client"("externalId");
CREATE UNIQUE INDEX "Client_inn_key" ON "Client"("inn");
CREATE UNIQUE INDEX "Client_maxUserId_key" ON "Client"("maxUserId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

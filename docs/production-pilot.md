# Production pilot runbook

## 1. Prepare VPS

- Install Docker Engine and Docker Compose plugin.
- Point the production domain to the VPS.
- Copy `.env.production.example` to `.env` and fill all real values.
- Generate `JWT_SECRET` with at least 32 random characters.
- Keep `ALLOW_DEV_AUTH=false` in production.

## 2. Required customer data

- Pilot clients: legal name, INN, delivery addresses, assigned manager, 1C price category.
- 1C supplier details: supplier name, INN, supplier code, address, VAT rate, required EDI codes.
- Messenger credentials: MAX and/or Telegram bot token.
- Final nomenclature and daily price files from 1C.

Use `docs/pilot-clients-template.csv` and `docs/onec-requisites-template.csv` to collect the data.

## 3. Deploy

```sh
docker compose --env-file .env up -d --build
docker compose logs -f app
```

The app container runs `prisma migrate deploy` before starting the backend.

For local database checks without the production app:

```sh
docker compose -p bakerylocal -f docker-compose.local.yml up -d postgres redis
cd backend
npm run db:migrate
```

If the project is stored in a non-Latin directory name, always pass `-p bakerylocal` or `COMPOSE_PROJECT_NAME=bakery`.

## 4. Create the first admin

Do not run demo seed in production. Create an admin from env:

```sh
docker compose --env-file .env exec app sh -lc 'ADMIN_EMAIL=admin@example.ru ADMIN_PASSWORD=replace-with-long-password ADMIN_NAME="Admin" npm run admin:create'
```

## 5. Backup

```sh
BACKUP_DIR=./backups ./scripts/backup-postgres.sh
```

Store backups outside the VPS as part of the customer operation process.

For a daily backup on a VPS, install the provided timer after copying the project to `/opt/bakery`:

```sh
sudo install -m 0644 deploy/bakery-backup.service /etc/systemd/system/
sudo install -m 0644 deploy/bakery-backup.timer /etc/systemd/system/
sudo mkdir -p /var/backups/bakery
sudo systemctl daemon-reload
sudo systemctl enable --now bakery-backup.timer
```

Test recovery on a non-production database before launch:

```sh
POSTGRES_DB=bakery_test ./scripts/restore-postgres.sh ./backups/backup.sql.gz
```

## 6. Smoke test

- Open `/api/health`.
- Login to `/manager`.
- Import nomenclature and daily prices.
- Assign price categories to pilot clients.
- Login as a pilot client and check catalog prices.
- Create one test order.
- Download XML from the order and import it into test 1C.

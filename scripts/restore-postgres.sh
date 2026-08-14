#!/usr/bin/env sh
set -eu

BACKUP_FILE="${1:?Usage: scripts/restore-postgres.sh path/to/backup.sql.gz}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"

test -f "$BACKUP_FILE"
gzip -dc "$BACKUP_FILE" | docker compose -f "$COMPOSE_FILE" exec -T postgres psql -U "${POSTGRES_USER:-bakery}" -d "${POSTGRES_DB:-bakery}"

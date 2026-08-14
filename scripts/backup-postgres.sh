#!/usr/bin/env sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-./backups}"
POSTGRES_SERVICE="${POSTGRES_SERVICE:-postgres}"
POSTGRES_DB="${POSTGRES_DB:-bakery}"
POSTGRES_USER="${POSTGRES_USER:-bakery}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP_DIR"
docker compose exec -T "$POSTGRES_SERVICE" pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" \
  | gzip > "$BACKUP_DIR/bakery-$STAMP.sql.gz"

find "$BACKUP_DIR" -name 'bakery-*.sql.gz' -mtime +"$RETENTION_DAYS" -delete
echo "Backup written to $BACKUP_DIR/bakery-$STAMP.sql.gz"

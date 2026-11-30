#!/usr/bin/env bash
set -euo pipefail

# Uso en crontab (diario a las 3:00 AM):
# 0 3 * * * /var/www/netcore-isp/deploy/scripts/backup-db.sh >> /var/log/netcore-backup.log 2>&1

BACKUPS_DIR="${BACKUPS_DIR:-/var/backups/netcore-isp}"
mkdir -p "$BACKUPS_DIR"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL no está definida." >&2
  exit 1
fi

FILENAME="db-$(date +%F-%H%M).sql.gz"
pg_dump "$DATABASE_URL" | gzip > "$BACKUPS_DIR/$FILENAME"

# Retención de 14 días
find "$BACKUPS_DIR" -name "db-*.sql.gz" -mtime +14 -delete
echo "Backup completado: $BACKUPS_DIR/$FILENAME"

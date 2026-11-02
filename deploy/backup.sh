#!/usr/bin/env bash
# Dumps the main database (users, meals, plans, chat). The cache, queue and cable databases are disposable and skipped.
# Keeps 14 days in /var/backups/askmydiet. If photos live on local disk (no AWS_S3_BUCKET), they are archived too.
# Copy /var/backups/askmydiet off the server (another machine or bucket): a backup on the same disk is not a backup.
set -euo pipefail

DEST=/var/backups/askmydiet
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p "$DEST"

PGPASSWORD="${COACH_DIET_API_DATABASE_PASSWORD:?missing COACH_DIET_API_DATABASE_PASSWORD}" \
  pg_dump --host="${DATABASE_HOST:-localhost}" --username=coach_diet_api --format=custom \
  --file="$DEST/db-$STAMP.dump" coach_diet_api_production

if [ -z "${AWS_S3_BUCKET:-}" ] && [ -d /var/www/askmydiet/app/storage ]; then
  tar -C /var/www/askmydiet/app -czf "$DEST/storage-$STAMP.tar.gz" storage
fi

find "$DEST" -type f -mtime +14 -delete
echo "backup done: $DEST/db-$STAMP.dump"

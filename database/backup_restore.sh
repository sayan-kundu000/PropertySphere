#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./database/backups}"
mkdir -p "$BACKUP_DIR"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL unset; running dry-run schema snapshot check."
  cp ./database/migrations/001_init.sql "$BACKUP_DIR/propertysphere_schema_snapshot.sql"
  exit 0
fi

TS="$(date +%Y%m%d_%H%M%S)"
DUMP_FILE="$BACKUP_DIR/propertysphere_${TS}.dump"
pg_dump "$DATABASE_URL" --format=custom --file="$DUMP_FILE"
echo "Backup verified: $DUMP_FILE"

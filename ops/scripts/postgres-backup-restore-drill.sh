#!/usr/bin/env bash
set -euo pipefail

# Usage:
#   DATABASE_URL=... ./ops/scripts/postgres-backup-restore-drill.sh
# Optional:
#   DRILL_DB_NAME=boop_restore_drill

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL is required"
  exit 1
fi

DRILL_DB_NAME="${DRILL_DB_NAME:-boop_restore_drill}"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT_DIR="data/backup-drills/postgres-${STAMP}"
mkdir -p "${OUT_DIR}"

echo "[drill] dumping prod DB schema+data"
pg_dump "${DATABASE_URL}" --format=custom --file "${OUT_DIR}/backup.dump"

BASE_URL="$(echo "${DATABASE_URL}" | sed -E "s#/(.+)$##")"
TARGET_URL="${BASE_URL}/${DRILL_DB_NAME}"

echo "[drill] recreating restore target DB ${DRILL_DB_NAME}"
dropdb --if-exists "${TARGET_URL}" || true
createdb "${TARGET_URL}"

echo "[drill] restoring backup into ${DRILL_DB_NAME}"
pg_restore --clean --if-exists --no-owner --no-privileges --dbname "${TARGET_URL}" "${OUT_DIR}/backup.dump"

echo "[drill] running validation queries"
{
  echo "select count(*) as messages from messages;"
  echo "select count(*) as memories from memories;"
  echo "select count(*) as automations from automations;"
  echo "select count(*) as reminders from payment_reminders;"
} | psql "${TARGET_URL}" > "${OUT_DIR}/validation.txt"

echo "[drill] completed. Artifacts:"
echo "  - ${OUT_DIR}/backup.dump"
echo "  - ${OUT_DIR}/validation.txt"

#!/usr/bin/env bash
set -euo pipefail

# Requires AWS-compatible CLI config or explicit env vars:
#   AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_DEFAULT_REGION
#   S3_ENDPOINT, S3_BUCKET

if [[ -z "${S3_BUCKET:-}" ]]; then
  echo "S3_BUCKET is required"
  exit 1
fi
if [[ -z "${S3_ENDPOINT:-}" ]]; then
  echo "S3_ENDPOINT is required"
  exit 1
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
OUT_DIR="data/backup-drills/s3-${STAMP}"
mkdir -p "${OUT_DIR}"

TMP_KEY="drill/${STAMP}/sample.txt"
TMP_FILE="${OUT_DIR}/sample.txt"
echo "backup-restore-drill-${STAMP}" > "${TMP_FILE}"

echo "[drill] uploading sample object"
aws --endpoint-url "${S3_ENDPOINT}" s3 cp "${TMP_FILE}" "s3://${S3_BUCKET}/${TMP_KEY}"

echo "[drill] downloading sample object"
aws --endpoint-url "${S3_ENDPOINT}" s3 cp "s3://${S3_BUCKET}/${TMP_KEY}" "${OUT_DIR}/downloaded.txt"

if ! diff -q "${TMP_FILE}" "${OUT_DIR}/downloaded.txt" >/dev/null; then
  echo "[drill] mismatch between uploaded and downloaded content"
  exit 2
fi

echo "[drill] listing object versions (if bucket versioning enabled)"
aws --endpoint-url "${S3_ENDPOINT}" s3api list-object-versions --bucket "${S3_BUCKET}" --prefix "${TMP_KEY}" > "${OUT_DIR}/versions.json" || true

echo "[drill] cleanup sample object"
aws --endpoint-url "${S3_ENDPOINT}" s3 rm "s3://${S3_BUCKET}/${TMP_KEY}"

echo "[drill] completed. Artifacts:"
echo "  - ${OUT_DIR}/versions.json"

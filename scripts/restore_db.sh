#!/usr/bin/env bash
set -euo pipefail

: "${RESTIC_PASSWORD:?Variable RESTIC_PASSWORD non définie}"
: "${S3_BACKUP_BUCKET:?Variable S3_BACKUP_BUCKET non définie}"
: "${S3_ENDPOINT:?Variable S3_ENDPOINT non définie}"
: "${S3_REGION:?Variable S3_REGION non définie}"
: "${S3_ACCESS_KEY_ID:?Variable S3_ACCESS_KEY_ID non définie}"
: "${S3_SECRET_ACCESS_KEY:?Variable S3_SECRET_ACCESS_KEY non définie}"
: "${SCALINGO_POSTGRESQL_URL:?Variable SCALINGO_POSTGRESQL_URL non définie}"

if [ "${APP:-}" = "maestro-prod" ]; then
  echo "Restauration interdite sur maestro-prod" >&2
  exit 1
fi

export AWS_ACCESS_KEY_ID="${S3_ACCESS_KEY_ID}"
export AWS_SECRET_ACCESS_KEY="${S3_SECRET_ACCESS_KEY}"

restore_dir="$(mktemp -d)"
trap 'rm -rf "${restore_dir}"' EXIT

restic -o s3.region="${S3_REGION}" -r "s3:${S3_ENDPOINT}/${S3_BACKUP_BUCKET}" --no-cache restore latest --target "${restore_dir}"

dump_dir="$(dirname "$(find "${restore_dir}" -name toc.dat -print -quit)")"
if [ ! -s "${dump_dir}/toc.dat" ]; then
  echo "Dump invalide : toc.dat absent ou vide dans le dernier snapshot, restauration annulée" >&2
  exit 1
fi

"$HOME/.apt/usr/lib/postgresql/18/bin/pg_restore" --dbname="${SCALINGO_POSTGRESQL_URL}" --clean --if-exists --no-owner --no-privileges --jobs=4 "${dump_dir}"

npm run migrate-latest -w server

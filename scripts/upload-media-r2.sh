#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

find public/apps -type f ! -name '.DS_Store' | sort | while IFS= read -r file; do
  key="${file#public/}"
  ext="$(printf '%s' "${file##*.}" | tr '[:upper:]' '[:lower:]')"
  case "$ext" in
    png) type="image/png" ;;
    jpg|jpeg) type="image/jpeg" ;;
    webp) type="image/webp" ;;
    svg) type="image/svg+xml" ;;
    *) echo "Skipping $key (unknown type)"; continue ;;
  esac
  echo "$key"
  npx wrangler r2 object put "cloudlab-web-assets/$key" --file "$file" --content-type "$type" --remote
done

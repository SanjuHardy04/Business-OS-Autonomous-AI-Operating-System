#!/usr/bin/env bash
set -euo pipefail
URL="${1:-}"
if [ -z "$URL" ]; then
  echo "Usage: $0 <health-check-url>"
  echo "Example: $0 https://staging.business-os.ai/health"
  exit 1
fi
MAX_RETRIES=10
RETRY_DELAY=3
for i in $(seq 1 "$MAX_RETRIES"); do
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$URL" 2>/dev/null || true)
  if [ "$HTTP_CODE" = "200" ]; then
    echo "Healthy (HTTP 200) on attempt $i"
    exit 0
  fi
  echo "Attempt $i/$MAX_RETRIES — got HTTP $HTTP_CODE, retrying in ${RETRY_DELAY}s..."
  sleep "$RETRY_DELAY"
done
echo "Smoke test failed — no HTTP 200 after $MAX_RETRIES attempts"
exit 1

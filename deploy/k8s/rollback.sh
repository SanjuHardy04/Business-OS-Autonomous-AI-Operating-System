#!/usr/bin/env bash
set -euo pipefail

NAMESPACE="aethos-business-os"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REVISION="${1:-0}"

echo "=== Aethos Business OS Rollback ==="

if [ "$REVISION" = "0" ]; then
  echo "→ Rolling back Helm release to previous revision..."
  helm rollback business-os --namespace "$NAMESPACE"
else
  echo "→ Rolling back Helm release to revision $REVISION..."
  helm rollback business-os "$REVISION" --namespace "$NAMESPACE"
fi

echo "=== Rollback complete ==="
echo ""
echo "To verify: $DIR/status.sh"

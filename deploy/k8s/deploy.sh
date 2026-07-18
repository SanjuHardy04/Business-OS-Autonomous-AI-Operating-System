#!/usr/bin/env bash
set -euo pipefail

NAMESPACE="aethos-business-os"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MODE="${1:-kustomize}"

echo "=== Aethos Business OS Deploy ==="
echo "Mode: $MODE"

case "$MODE" in
  kustomize)
    echo "→ Deploying with kustomize..."
    kubectl apply -k "$DIR" --wait
    ;;
  helm)
    echo "→ Deploying with Helm..."
    helm upgrade --install business-os "$DIR/helm" \
      --namespace "$NAMESPACE" \
      --create-namespace \
      --wait \
      --timeout 10m
    ;;
  dry-run)
    echo "→ Dry-run with helm template..."
    helm template business-os "$DIR/helm" \
      --namespace "$NAMESPACE" \
      --create-namespace
    ;;
  *)
    echo "Usage: $0 {kustomize|helm|dry-run}"
    exit 1
    ;;
esac

echo "=== Deploy complete ==="
echo ""
echo "To check status: $DIR/status.sh"

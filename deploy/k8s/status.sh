#!/usr/bin/env bash
set -euo pipefail

NAMESPACE="aethos-business-os"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "=== Aethos Business OS Status ==="
echo ""

echo "--- Pods ---"
kubectl get pods -n "$NAMESPACE" -o wide 2>&1 || echo "(no pods found)"

echo ""
echo "--- Services ---"
kubectl get svc -n "$NAMESPACE" 2>&1 || echo "(no services found)"

echo ""
echo "--- Deployments ---"
kubectl get deployments -n "$NAMESPACE" -o wide 2>&1 || echo "(no deployments found)"

echo ""
echo "--- HPAs ---"
kubectl get hpa -n "$NAMESPACE" 2>&1 || echo "(no HPAs found)"

echo ""
echo "--- Network Policies ---"
kubectl get networkpolicies -n "$NAMESPACE" 2>&1 || echo "(no network policies found)"

echo ""
echo "--- Resource Quotas ---"
kubectl get resourcequota -n "$NAMESPACE" 2>&1 || echo "(no resource quotas found)"

echo ""
echo "--- Ingress ---"
kubectl get ingress -n "$NAMESPACE" 2>&1 || echo "(no ingress found)"

echo ""
echo "=== End of status ==="

# Kubernetes Deployment — Business OS

Deploy the Business OS platform to a Kubernetes cluster using Kustomize.

## Prerequisites

- Kubernetes cluster 1.28+
- `kubectl` configured with cluster access
- `kustomize` (built into `kubectl` v1.21+)
- Container registry access to `aethos/business-os:latest` (or your image)
- cert-manager installed (for TLS)
- nginx-ingress controller installed

## Quick Start

```bash
# 1. Review and set secrets
kubectl apply -f deploy/k8s/secret.yaml

# 2. Set your domain in ingress.yaml
# Replace YOUR_DOMAIN_HERE with your actual domain

# 3. Deploy everything
kubectl apply -k deploy/k8s/

# 4. Verify
kubectl -n aethos-business-os get pods
kubectl -n aethos-business-os get svc
kubectl -n aethos-business-os get ingress
```

## Architecture

The Business OS runs a **multi-agent AI system** on Kubernetes with:

| Tier | Agents | Description |
|------|--------|-------------|
| Orchestrator | `master-orchestrator` | Top-level routing, job dispatch, cross-agent coordination |
| Exec Ops | `execops-head`, `ceo-ai`, `cfo-ai` | Executive operations, strategic planning, financial analysis |
| Sec Risk | `secrisk-head` | Security monitoring, threat detection, compliance |
| Engineering | `engineering-head` | Code review, architecture, technical oversight |
| Marketing | `marketing-head` | Campaign management, content strategy |
| Sales | `sales-head` | Lead management, pipeline analysis, CRM |

Each agent runs as a Deployment + ClusterIP Service + HPA with liveness/readiness probes.

## Configuration

| Resource | File | Description |
|----------|------|-------------|
| Namespace | `namespace.yaml` | `aethos-business-os` tenant namespace |
| ConfigMap | `configmap.yaml` | Non-sensitive env vars (PORT, NODE_ENV) |
| Secret | `secret.yaml` | API keys — edit before deploying |
| PVC | `pvc.yaml` | 10Gi persistent volume for agent data |
| RBAC | `base/rbac.yaml` | ServiceAccounts + Roles + RoleBindings (7 SAs) |
| NetworkPolicy | `base/network-policy.yaml` | Default deny ingress, allow internal, allow egress |
| ResourceQuota | `base/resource-quota.yaml` | 8 CPU / 16Gi requests, LimitRange per container |
| Blue-Green Deploy | `deployment-blue.yaml`, `deployment-green.yaml` | Zero-downtime blue-green main app |
| Service | `service-bluegreen.yaml` | Blue-green traffic routing |
| HPA | `hpa.yaml` | Main app CPU 50%, 1-5 replicas |
| PDB | `pdb.yaml` | minAvailable 1 — keeps 1 pod during disruptions |
| Ingress | `ingress.yaml` | TLS via cert-manager, nginx ingress class |
| Agent Deployments | `agents/*/deployment*.yaml` | Per-agent deployments with probes + resource limits |
| Agent Services | `agents/*/service.yaml` | ClusterIP per agent on port 3001 |
| Agent HPAs | `agents/*/hpa.yaml` | CPU 60-70%, 1-3 replicas |

## Deploy Methods

### Option 1: Kustomize (simple)
```bash
# Set secrets, then:
kubectl apply -k deploy/k8s/

# Verify all agents
kubectl -n aethos-business-os get pods
kubectl -n aethos-business-os get svc
kubectl -n aethos-business-os get hpa
```

### Option 2: Helm (recommended for production)
```bash
# Deploy with Helm
./deploy/k8s/deploy.sh helm

# Or manually:
helm upgrade --install business-os deploy/k8s/helm \
  --namespace aethos-business-os \
  --create-namespace \
  --wait \
  --timeout 10m
```

### Option 3: Dry-run / template review
```bash
./deploy/k8s/deploy.sh dry-run
# Or:
helm template business-os deploy/k8s/helm --namespace aethos-business-os
```

## Status & Rollback

```bash
# View all resources
./deploy/k8s/status.sh

# Rollback Helm release to previous revision
./deploy/k8s/rollback.sh

# Rollback to specific revision
./deploy/k8s/rollback.sh 3
```

## Adding a New Agent

1. Add ServiceAccount in `base/rbac.yaml`
2. Create `agents/<dept>/deployment-<name>.yaml` with `AGENT_ID` env
3. Add to `kustomization.yaml`
4. Add agent entry to `helm/values.yaml`
5. Run tests: `bun test deploy/k8s/__tests__/`

## Customization

### Image
Edit each deployment or set globally in Helm values:
```yaml
image:
  repository: aethos/business-os
  tag: v1.2.3
```

### Helm Overrides
```bash
helm upgrade --install business-os deploy/k8s/helm \
  -f deploy/k8s/helm/values.yaml \
  --set masterOrchestrator.resources.requests.cpu=1
```

### Secrets
Set your actual API keys:
```bash
kubectl -n aethos-business-os create secret generic business-os-secrets \
  --from-literal=ANTHROPIC_API_KEY=sk-ant-... \
  --from-literal=OPENAI_API_KEY=sk-... \
  --from-literal=SESSION_SECRET=... \
  --dry-run=client -o yaml | kubectl apply -f -
```

## Production Checklist

- [ ] TLS certificate configured (cert-manager + Let's Encrypt)
- [ ] Ingress domain set to real hostname
- [ ] Secrets populated with real API keys
- [ ] Resource requests/limits tuned to workload
- [ ] HPA metrics verified (custom metrics if needed)
- [ ] PVC storage class matches cluster
- [ ] PodDisruptionBudget verified for multi-node cluster
- [ ] Network policies tested (default-deny-ingress blocks unapproved traffic)
- [ ] RBAC least-privilege verified per agent ServiceAccount
- [ ] ResourceQuota + LimitRange enforced for noisy-neighbor protection
- [ ] Helm chart renders clean (`helm template`)
- [ ] Validation tests pass (`bun test deploy/k8s/__tests__/`)
- [ ] Monitoring (Prometheus) and alerting set up
- [ ] Helm values reviewed for environment-specific overrides
- [ ] Agent health endpoints verified (liveness + readiness probes)

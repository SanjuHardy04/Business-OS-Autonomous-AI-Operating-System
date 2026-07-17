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

## Configuration

| Resource | File | Description |
|----------|------|-------------|
| Namespace | `namespace.yaml` | `aethos-business-os` tenant namespace |
| ConfigMap | `configmap.yaml` | Non-sensitive env vars (PORT, NODE_ENV) |
| Secret | `secret.yaml` | API keys — edit before deploying |
| PVC | `pvc.yaml` | 10Gi persistent volume for agent data |
| Deployment | `deployment.yaml` | 1 replica (HPA 1-5), rolling update, probes |
| Service | `service.yaml` | ClusterIP on port 3001 |
| HPA | `hpa.yaml` | CPU 50% target, 1-5 replicas |
| PDB | `pdb.yaml` | minAvailable 1 — keeps 1 pod during disruptions |
| Ingress | `ingress.yaml` | TLS via cert-manager, nginx ingress class |

## Customization

### Image
Edit `deployment.yaml` to change the image tag:
```yaml
image: aethos/business-os:v1.2.3
imagePullPolicy: Always
```

### Resources
Adjust requests/limits in `deployment.yaml`:
```yaml
resources:
  requests:
    cpu: 500m
    memory: 512Mi
  limits:
    cpu: 2000m
    memory: 2Gi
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
- [ ] Network policies configured (optional)
- [ ] Monitoring (Prometheus) and alerting set up

import { describe, it, expect } from "bun:test";
import { readdirSync, readFileSync, existsSync } from "fs";
import { join, resolve } from "path";
import { parse, Document } from "yaml";

const K8S_DIR = resolve(import.meta.dir, "..");

describe("deploy/k8s/ layout", () => {
  const entries = readdirSync(K8S_DIR, { withFileTypes: true });

  it("has required base manifests", () => {
    const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name);
    expect(dirs).toContain("base");
    expect(dirs).toContain("helm");
    expect(dirs).toContain("agents");
    expect(dirs).toContain("__tests__");
  });

  it("has required scripts", () => {
    const files = entries.filter((e) => e.isFile()).map((e) => e.name);
    expect(files).toContain("deploy.sh");
    expect(files).toContain("status.sh");
    expect(files).toContain("rollback.sh");
    expect(files).toContain("kustomization.yaml");
    expect(files).toContain("README.md");
  });

  it("has Helm chart with required files", () => {
    const helmDir = join(K8S_DIR, "helm");
    const helmFiles = readdirSync(helmDir, { withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => e.name);
    expect(helmFiles).toContain("Chart.yaml");
    expect(helmFiles).toContain("values.yaml");
    const templates = readdirSync(join(helmDir, "templates"));
    expect(templates.length).toBeGreaterThanOrEqual(5);
  });
});

describe("Base manifest validation", () => {
  const BASE = join(K8S_DIR, "base");
  if (!existsSync(BASE)) return;

  function readYaml(path: string): Document[] {
    const content = readFileSync(path, "utf-8");
    return content
      .split(/---\n/)
      .filter((s) => s.trim())
      .map((s) => parse(s));
  }

  it("rbac.yaml has valid ServiceAccounts and Roles", () => {
    const docs = readYaml(join(BASE, "rbac.yaml"));
    const kinds = docs.map((d) => d.kind);
    expect(kinds.filter((k) => k === "ServiceAccount").length).toBeGreaterThanOrEqual(6);
    expect(kinds).toContain("Role");
    expect(kinds).toContain("RoleBinding");
  });

  it("network-policy.yaml blocks ingress by default", () => {
    const docs = readYaml(join(BASE, "network-policy.yaml"));
    const deny = docs.find(
      (d) => d.metadata?.name === "default-deny-ingress"
    );
    expect(deny).toBeDefined();
    expect(deny!.spec.policyTypes).toContain("Ingress");
    expect(deny!.spec.podSelector).toEqual({});
  });

  it("resource-quota.yaml has compute limits", () => {
    const docs = readYaml(join(BASE, "resource-quota.yaml"));
    const quota = docs.find((d) => d.kind === "ResourceQuota");
    expect(quota).toBeDefined();
    expect(quota!.spec.hard["requests.cpu"]).toBeDefined();
    expect(quota!.spec.hard["requests.memory"]).toBeDefined();

    const limitRange = docs.find((d) => d.kind === "LimitRange");
    expect(limitRange).toBeDefined();
  });
});

describe("Agent manifest validation", () => {
  const AGENTS = join(K8S_DIR, "agents");
  if (!existsSync(AGENTS)) return;

  const depts = readdirSync(AGENTS, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name);

  it("has all required agent directories", () => {
    expect(depts).toContain("master-orchestrator");
    expect(depts).toContain("execops");
    expect(depts).toContain("secrisk");
    expect(depts).toContain("engineering");
    expect(depts).toContain("marketing");
    expect(depts).toContain("sales");
  });

  it("master-orchestrator has deployment, service, hpa", () => {
    const files = readdirSync(join(AGENTS, "master-orchestrator"));
    expect(files).toContain("deployment.yaml");
    expect(files).toContain("service.yaml");
    expect(files).toContain("hpa.yaml");
  });

  it("every deployment.yaml is valid YAML with apiVersion/kind", () => {
    function checkDeployments(dir: string) {
      const entries = readdirSync(dir, { withFileTypes: true });
      for (const e of entries) {
        if (e.isDirectory()) checkDeployments(join(dir, e.name));
        if (e.isFile() && e.name === "deployment.yaml") {
          const doc = parse(readFileSync(join(dir, e.name), "utf-8"));
          expect(doc.apiVersion).toBe("apps/v1");
          expect(doc.kind).toBe("Deployment");
          expect(doc.spec.template.spec.containers.length).toBeGreaterThanOrEqual(1);
        }
      }
    }
    checkDeployments(AGENTS);
  });
});

describe("Helm chart validation", () => {
  const HELM = join(K8S_DIR, "helm");

  it("Chart.yaml has valid metadata", () => {
    const chart = parse(readFileSync(join(HELM, "Chart.yaml"), "utf-8"));
    expect(chart.apiVersion).toBe("v2");
    expect(chart.name).toBe("business-os");
    expect(chart.type).toBe("application");
  });

  it("values.yaml has agent department structure", () => {
    const values = parse(readFileSync(join(HELM, "values.yaml"), "utf-8"));
    expect(values.agents.departments).toBeDefined();
    const depts = Object.keys(values.agents.departments);
    expect(depts).toContain("exec-ops");
    expect(depts).toContain("sec-risk");
    expect(depts).toContain("engineering");
    expect(depts).toContain("marketing");
    expect(depts).toContain("sales");
  });
});

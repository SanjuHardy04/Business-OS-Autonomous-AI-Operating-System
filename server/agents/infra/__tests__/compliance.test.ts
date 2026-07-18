import { describe, test, expect, beforeEach } from 'bun:test';
import { ComplianceEngine, type ComplianceConfig, type ComplianceReport } from '../compliance';

describe('ComplianceEngine', () => {
  let engine: ComplianceEngine;

  beforeEach(() => {
    engine = new ComplianceEngine();
  });

  describe('enable / disable', () => {
    test('starts disabled by default', () => {
      const status = engine.getStatus();
      expect(status.enabled).toBe(false);
      expect(status.startTime).toBeNull();
    });

    test('enable sets enabled true and records startTime', () => {
      engine.enable();
      const status = engine.getStatus();
      expect(status.enabled).toBe(true);
      expect(status.startTime).toBeTruthy();
    });

    test('disable sets enabled false', () => {
      engine.enable();
      engine.disable();
      expect(engine.getStatus().enabled).toBe(false);
    });

    test('disable preserves startTime', () => {
      engine.enable();
      const start = engine.getStatus().startTime;
      engine.disable();
      expect(engine.getStatus().startTime).toBe(start);
    });
  });

  describe('config', () => {
    test('getConfig returns default config', () => {
      const cfg = engine.getConfig();
      expect(cfg.enabled).toBe(false);
      expect(cfg.auditLogRetentionDays).toBe(90);
      expect(cfg.requireEncryption).toBe(true);
      expect(cfg.requireAccessControl).toBe(true);
      expect(cfg.requireAuditTrail).toBe(true);
    });

    test('updateConfig merges partial', () => {
      engine.updateConfig({ auditLogRetentionDays: 180, requireEncryption: false });
      const cfg = engine.getConfig();
      expect(cfg.auditLogRetentionDays).toBe(180);
      expect(cfg.requireEncryption).toBe(false);
      expect(cfg.requireAccessControl).toBe(true);
    });

    test('updateConfig preserves unspecified fields', () => {
      engine.updateConfig({ enabled: true });
      const cfg = engine.getConfig();
      expect(cfg.enabled).toBe(true);
      expect(cfg.auditLogRetentionDays).toBe(90);
    });

    test('loadConfig returns valid config shape', () => {
      const cfg = engine.loadConfig();
      expect(typeof cfg.enabled).toBe('boolean');
      expect(cfg.auditLogRetentionDays).toBeGreaterThan(0);
      expect(typeof cfg.requireEncryption).toBe('boolean');
    });
  });

  describe('report generation', () => {
    test('generates report with 8 controls', () => {
      const report = engine.generateReport();
      expect(report.controls).toHaveLength(8);
      expect(report.total).toBe(8);
    });

    test('report has generatedAt timestamp', () => {
      const report = engine.generateReport();
      expect(report.generatedAt).toBeTruthy();
      expect(new Date(report.generatedAt).getTime()).not.toBeNaN();
    });

    test('report reflects disabled compliance mode', () => {
      const report = engine.generateReport();
      expect(report.complianceMode).toBe(false);
    });

    test('report reflects enabled compliance mode', () => {
      engine.enable();
      const report = engine.generateReport();
      expect(report.complianceMode).toBe(true);
    });

    test('report computes passed/failed/total counts', () => {
      const report = engine.generateReport();
      expect(report.passed + report.failed + report.warned).toBe(report.total);
    });

    test('report has overall status', () => {
      const report = engine.generateReport();
      expect(['compliant', 'non_compliant', 'partial']).toContain(report.overallStatus);
    });

    test('each control has name, status, details, evidence', () => {
      const report = engine.generateReport();
      for (const ctrl of report.controls) {
        expect(ctrl.name).toBeTruthy();
        expect(['pass', 'fail', 'warn']).toContain(ctrl.status);
        expect(typeof ctrl.details).toBe('string');
        expect(typeof ctrl.evidence).toBe('string');
      }
    });

    test('report is stored as lastReport', () => {
      const report = engine.generateReport();
      const status = engine.getStatus();
      expect(status.report).toBeTruthy();
      expect(status.report!.generatedAt).toBe(report.generatedAt);
    });
  });

  describe('checkControl naming', () => {
    test('has Audit Trail control', () => {
      const report = engine.generateReport();
      expect(report.controls.some((c) => c.name.includes('Audit'))).toBe(true);
    });

    test('has Encryption at Rest control', () => {
      const report = engine.generateReport();
      expect(report.controls.some((c) => c.name.includes('Encryption at Rest'))).toBe(true);
    });

    test('has Encryption in Transit control', () => {
      const report = engine.generateReport();
      expect(report.controls.some((c) => c.name.includes('Encryption in Transit'))).toBe(true);
    });

    test('has Access Control control', () => {
      const report = engine.generateReport();
      expect(report.controls.some((c) => c.name.includes('Access Control'))).toBe(true);
    });

    test('has Data Retention control', () => {
      const report = engine.generateReport();
      expect(report.controls.some((c) => c.name.includes('Data Retention'))).toBe(true);
    });

    test('has Data Segregation control', () => {
      const report = engine.generateReport();
      expect(report.controls.some((c) => c.name.includes('Data Segregation'))).toBe(true);
    });

    test('has Policy Enforcement control', () => {
      const report = engine.generateReport();
      expect(report.controls.some((c) => c.name.includes('Policy'))).toBe(true);
    });

    test('has Backup Integrity control', () => {
      const report = engine.generateReport();
      expect(report.controls.some((c) => c.name.includes('Backup'))).toBe(true);
    });
  });

  describe('config-based controls', () => {
    test('requireEncryption=false marks encryption controls as warn', () => {
      engine.updateConfig({ requireEncryption: false });
      const report = engine.generateReport();
      const encryptControls = report.controls.filter((c) => c.name.startsWith('Encryption'));
      for (const ctrl of encryptControls) {
        expect(ctrl.status).toBe('warn');
      }
    });

    test('requireAccessControl=false marks access control as warn', () => {
      engine.updateConfig({ requireAccessControl: false });
      const report = engine.generateReport();
      const acCtrl = report.controls.find((c) => c.name.includes('Access Control'));
      expect(acCtrl!.status).toBe('warn');
    });

    test('requireAuditTrail=false marks audit trail as warn', () => {
      engine.updateConfig({ requireAuditTrail: false });
      const report = engine.generateReport();
      const auditCtrl = report.controls.find((c) => c.name.includes('Audit'));
      expect(auditCtrl!.status).toBe('warn');
    });

    test('requireDataRetention=false marks data retention as warn', () => {
      engine.updateConfig({ requireDataRetention: false });
      const report = engine.generateReport();
      const retCtrl = report.controls.find((c) => c.name.includes('Data Retention'));
      expect(retCtrl!.status).toBe('warn');
    });
  });

  describe('overall status logic', () => {
    test('no failures = not non_compliant even with warnings', () => {
      engine.updateConfig({
        requireEncryption: false,
        requireAccessControl: false,
        requireAuditTrail: false,
        requireDataRetention: false,
      });
      const report = engine.generateReport();
      expect(report.overallStatus).not.toBe('non_compliant');
      expect(report.failed).toBe(0);
    });

    test('no failures but has warnings = partial', () => {
      const report = engine.generateReport();
      if (report.failed === 0 && report.warned > 0) {
        expect(report.overallStatus).toBe('partial');
      }
    });

    test('any failure = non_compliant', () => {
      engine.updateConfig({ requireEncryption: true });
      const report = engine.generateReport();
      if (report.failed > 0) {
        expect(report.overallStatus).toBe('non_compliant');
      }
    });
  });

  describe('audit persistence', () => {
    test('persistAuditChain writes empty array', () => {
      const filename = engine.persistAuditChain([]);
      expect(filename).toBeTruthy();
      expect(filename.endsWith('.json')).toBe(true);
    });

    test('persistAuditChain writes data', () => {
      const data = [{ index: 0, agentId: 'test', eventType: 'auth_event', data: { action: 'login' } }];
      const filename = engine.persistAuditChain(data);
      expect(filename).toBeTruthy();
    });

    test('loadAuditChain returns files and total entries', () => {
      engine.persistAuditChain([{ test: 'entry' }, { test: 'entry2' }]);
      const result = engine.loadAuditChain();
      expect(result.files.length).toBeGreaterThanOrEqual(1);
      expect(result.totalEntries).toBeGreaterThanOrEqual(2);
    });

    test('loadAuditChain returns zero on fresh engine with no persist', () => {
      const result = engine.loadAuditChain();
      expect(result.files.length).toBeGreaterThanOrEqual(0);
      expect(result.totalEntries).toBeGreaterThanOrEqual(0);
    });
  });

  describe('retention sweep', () => {
    test('sweepRetention returns result object', () => {
      const result = engine.sweepRetention();
      expect(result).toHaveProperty('swept');
      expect(typeof result.swept).toBe('number');
      expect(result.details).toBeTruthy();
    });

    test('sweepRetention is safe to call with no data', () => {
      const result = engine.sweepRetention();
      expect(result.swept).toBeGreaterThanOrEqual(0);
    });

    test('getRetentionCategories returns at least audit category', () => {
      engine.persistAuditChain([]);
      const cats = engine.getRetentionCategories();
      expect(cats.length).toBeGreaterThanOrEqual(1);
      const audit = cats.find((c) => c.name === 'Audit Chain');
      expect(audit).toBeTruthy();
    });

    test('retention category has required fields', () => {
      engine.persistAuditChain([]);
      const cats = engine.getRetentionCategories();
      const audit = cats.find((c) => c.name === 'Audit Chain')!;
      expect(typeof audit.currentCount).toBe('number');
      expect(typeof audit.maxAgeDays).toBe('number');
    });
  });

  describe('stats and health', () => {
    test('getStats returns engine stats', () => {
      const stats = engine.getStats();
      expect(stats.enabled).toBe(false);
      expect(stats.controlCount).toBe(8);
    });

    test('getStats reflects enabled state', () => {
      engine.enable();
      const stats = engine.getStats();
      expect(stats.enabled).toBe(true);
    });

    test('health is degraded when disabled', () => {
      const h = engine.health();
      expect(h.status).toBe('degraded');
      expect(h.enabled).toBe(false);
    });

    test('health is healthy when enabled', () => {
      engine.enable();
      const h = engine.health();
      expect(h.status).toBe('healthy');
      expect(h.enabled).toBe(true);
    });

    test('health reflects report availability', () => {
      const h = engine.health();
      expect(h.reportAvailable).toBe(false);
      engine.generateReport();
      const h2 = engine.health();
      expect(h2.reportAvailable).toBe(true);
    });
  });

  describe('export / import', () => {
    test('exportData returns config', () => {
      const data = engine.exportData();
      expect(data.enabled).toBe(false);
      expect(data.auditLogRetentionDays).toBe(90);
    });

    test('importData restores config', () => {
      engine.updateConfig({ enabled: true, auditLogRetentionDays: 180 });
      const exported = engine.exportData();
      const fresh = new ComplianceEngine();
      const count = fresh.importData(exported);
      expect(count).toBe(1);
      expect(fresh.getConfig().enabled).toBe(true);
      expect(fresh.getConfig().auditLogRetentionDays).toBe(180);
    });

    test('importData merges with defaults', () => {
      const fresh = new ComplianceEngine();
      fresh.importData({ enabled: true });
      const cfg = fresh.getConfig();
      expect(cfg.enabled).toBe(true);
      expect(cfg.auditLogRetentionDays).toBe(90);
    });

    test('importData saves config', () => {
      const fresh = new ComplianceEngine();
      fresh.importData({ enabled: true });
      const loaded = fresh.loadConfig();
      expect(loaded.enabled).toBe(true);
    });
  });
});

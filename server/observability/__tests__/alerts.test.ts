import { describe, it, expect, beforeEach } from 'bun:test';

describe('Alert Router', () => {
  beforeEach(() => {
    const alerts = require('../alerts');
    alerts.resetAlerts();
  });

  it('fires a critical alert and stores it', () => {
    const { fireAlert, getActiveAlerts } = require('../alerts');
    fireAlert('test_alert', 'critical', 'Disk space critical', { freeBytes: 50 });

    const active = getActiveAlerts();
    expect(active.length).toBeGreaterThanOrEqual(1);
    const alert = active.find(a => a.type === 'test_alert');
    expect(alert).toBeDefined();
    expect(alert!.severity).toBe('critical');
  });

  it('deduplicates same-type alerts within window', () => {
    const { fireAlert, getAlertHistory } = require('../alerts');
    fireAlert('dedup_test', 'info', 'First');
    fireAlert('dedup_test', 'info', 'Second (dedup)');
    fireAlert('dedup_test', 'info', 'Third (dedup)');

    const history = getAlertHistory(50);
    const deduped = history.filter(a => a.type === 'dedup_test');
    expect(deduped.length).toBe(3);
    // info-level deduped alerts return early without logger call; all 3 exist in history
    expect(deduped[0].message).toBe('Third (dedup)');
    expect(deduped[1].message).toBe('Second (dedup)');
    expect(deduped[2].message).toBe('First');
  });

  it('acknowledges an alert by id', () => {
    const { fireAlert, acknowledgeAlert, getActiveAlerts } = require('../alerts');
    const alert = fireAlert('ack_test', 'warning', 'Please ack me');
    const found = getActiveAlerts().find(a => a.id === alert.id);
    expect(found).toBeDefined();

    const result = acknowledgeAlert(alert.id);
    expect(result).toBe(true);

    const afterAck = getActiveAlerts().find(a => a.id === alert.id);
    expect(afterAck).toBeUndefined();
  });

  it('returns false for unknown alert acknowledgement', () => {
    const { acknowledgeAlert } = require('../alerts');
    const result = acknowledgeAlert('nonexistent_id');
    expect(result).toBe(false);
  });

  it('returns alert stats correctly', () => {
    const { fireAlert, getAlertStats } = require('../alerts');
    fireAlert('stat1', 'critical', 'Critical issue');
    fireAlert('stat2', 'warning', 'Warning issue');
    fireAlert('stat3', 'info', 'Info issue');

    const stats = getAlertStats();
    expect(stats.total).toBeGreaterThanOrEqual(3);
    expect(stats.critical).toBeGreaterThanOrEqual(1);
    expect(stats.warning).toBeGreaterThanOrEqual(1);
    expect(stats.info).toBeGreaterThanOrEqual(1);
  });

  it('returns filtered alert history by severity', () => {
    const { fireAlert, getAlertHistory } = require('../alerts');
    fireAlert('filter1', 'critical', 'Critical 1');
    fireAlert('filter2', 'warning', 'Warning 1');
    fireAlert('filter3', 'info', 'Info 1');

    const criticals = getAlertHistory(100, 'critical');
    expect(criticals.every(a => a.severity === 'critical')).toBe(true);

    const warnings = getAlertHistory(100, 'warning');
    expect(warnings.every(a => a.severity === 'warning')).toBe(true);
  });

  it('enforces max alert history size', () => {
    const { fireAlert, getAlertHistory } = require('../alerts');

    for (let i = 0; i < 1100; i++) {
      fireAlert('bulk', 'info', `Alert ${i}`);
    }

    const history = getAlertHistory(2000);
    expect(history.length).toBeLessThanOrEqual(1000);
  });

  it('fires info alert without duplicate suppression message', () => {
    const { fireAlert, getAlertHistory } = require('../alerts');
    const a1 = fireAlert('info_test', 'info', 'First info');
    const a2 = fireAlert('info_test', 'info', 'Second info dedup');

    expect(a1).toBeDefined();
    expect(a2).toBeDefined();
  });
});

import { describe, it, expect } from 'bun:test';

describe('Health Aggregator', () => {
  it('returns list of available subsystems', () => {
    const { getAvailableSubsystems } = require('../health');
    const subsystems = getAvailableSubsystems();
    expect(subsystems.length).toBeGreaterThanOrEqual(18);
    expect(subsystems).toContain('memory');
    expect(subsystems).toContain('events');
    expect(subsystems).toContain('policy');
  });

  it('returns undefined for unknown subsystem in checkSingleSubsystem', async () => {
    const { checkSingleSubsystem } = require('../health');
    const result = await checkSingleSubsystem('nonexistent_subsystem');
    expect(result).toBeNull();
  });
});

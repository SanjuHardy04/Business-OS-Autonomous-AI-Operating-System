import { test, expect } from 'bun:test';

test('diagnose keystore state', () => {
  const { listConfiguredProviders, hasAnyKeys } = require('./keystore');
  console.log('=== DIAG: Keystore providers:', listConfiguredProviders());
  console.log('=== DIAG: hasAnyKeys:', hasAnyKeys());
});

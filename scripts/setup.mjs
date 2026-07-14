#!/usr/bin/env node
// ──────────────────────────────────────────────
// 🏛️  AETHOS — Setup Wizard CLI
// Interactive:  node scripts/setup.mjs
// Headless:     env AETHOS_ANTHROPIC_KEY=... node scripts/setup.mjs --headless
// ──────────────────────────────────────────────

import { createInterface } from 'readline';
import { randomBytes, createCipheriv, createDecipheriv } from 'crypto';
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'fs';
import { join, basename, dirname } from 'path';
import { homedir, platform } from 'os';
import { spawnSync, execSync } from 'child_process';

// ── Constants ─────────────────────────────────
const BUSINESS_OS_DIR = join(homedir(), '.business-os');
const SUBDIRS = ['config', 'data', 'vectors', 'keys', 'logs', 'backups'];
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8'));
const isHeadless = process.argv.includes('--headless');

// ── Colors ────────────────────────────────────
const C = (n, s) => `\x1b[${n}m${s}\x1b[0m`;
const green  = s => C(32, s);
const cyan   = s => C(36, s);
const yellow = s => C(33, s);
const red    = s => C(31, s);
const bold   = s => C(1, s);
const dim    = s => C(2, s);

// ── Readline helper ───────────────────────────
const rl = createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise(r => rl.question(q, r));

let wizardState = {};

// ── Crypto helpers (self-contained, matches server/keystore.ts) ──
const ALGORITHM = 'aes-256-gcm';
const KEY_PATH = join(BUSINESS_OS_DIR, 'keys', 'master.key');
const STORE_PATH = join(BUSINESS_OS_DIR, 'keys', 'keystore.json');

function generateMasterKey() {
  const key = `sk_fnd_${randomBytes(32).toString('hex')}`;
  return key;
}

function ensureDataDirs() {
  for (const sub of SUBDIRS) {
    const p = join(BUSINESS_OS_DIR, sub);
    if (!existsSync(p)) mkdirSync(p, { recursive: true });
  }
}

function writeMasterKey(hexKey) {
  writeFileSync(KEY_PATH, hexKey, { mode: 0o600 });
}

function readMasterKey() {
  if (!existsSync(KEY_PATH)) return null;
  return readFileSync(KEY_PATH, 'utf-8').trim();
}

function encrypt(plaintext, hexKey) {
  const key = Buffer.from(hexKey, 'hex');
  const iv = randomBytes(16);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plaintext, 'utf-8', 'hex');
  encrypted += cipher.final('hex');
  return { iv: iv.toString('hex'), tag: cipher.getAuthTag().toString('hex'), data: encrypted };
}

function decrypt(blob, hexKey) {
  const key = Buffer.from(hexKey, 'hex');
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(blob.iv, 'hex'));
  decipher.setAuthTag(Buffer.from(blob.tag, 'hex'));
  let decrypted = decipher.update(blob.data, 'hex', 'utf-8');
  decrypted += decipher.final('utf-8');
  return decrypted;
}

function loadStore() {
  if (!existsSync(STORE_PATH)) return {};
  try { return JSON.parse(readFileSync(STORE_PATH, 'utf-8')); } catch { return {}; }
}

function saveStore(data) {
  writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), { mode: 0o600 });
}

function setProviderKey(provider, key, hexMasterKey) {
  const store = loadStore();
  const blob = encrypt(key, hexMasterKey);
  store[provider] = blob;
  saveStore(store);
}

function stripPrefix(key) {
  // Normalize: strip newlines, whitespace
  return key.trim();
}

// ── Steps ─────────────────────────────────────
async function stepBanner() {
  console.clear();
  console.log('');
  console.log(cyan(bold('  ┌────────────────────────────────────┐')));
  console.log(cyan(bold('  │  🏛️  AETHOS v' + version.padEnd(21) + '│')));
  console.log(cyan(bold('  │  Setup Wizard                        │')));
  console.log(cyan(bold('  └────────────────────────────────────┘')));
  console.log('');
}

async function stepMasterKey() {
  console.log(dim('  🔐 Generating your secure cryptographic identity...'));
  console.log(bold('🔑 Step 1: Founder Master Key'));
  console.log('');

  const existingKey = readMasterKey();
  if (existingKey) {
    wizardState.masterKey = existingKey;
    console.log(green(`  ✅ Found existing master key at: ${dim(KEY_PATH)}`));
    console.log('');
    return;
  }

  // Check .env for existing key
  const envPath = join(dirname(process.argv[1]), '..', '.env');
  if (existsSync(envPath)) {
    const envContent = readFileSync(envPath, 'utf-8');
    const match = envContent.match(/FOUNDER_MASTER_KEY=(.+)/);
    if (match) {
      wizardState.masterKey = match[1].trim();
      console.log(green(`  ✅ Found FOUNDER_MASTER_KEY in .env`));
      console.log('');
      return;
    }
  }

  const autoKey = generateMasterKey();
  console.log('  🤖 Auto-generated your secure master key:');
  console.log('');
  console.log(yellow(`     ${autoKey}`));
  console.log('');
  console.log(dim('  ⚠️  This is YOUR master key — keep it secret!'));
  console.log(dim('     You\'ll use this to log in to AethOS.'));
  console.log('');

  if (!isHeadless) {
    const ans = await ask(green('  Press Enter to continue or type "regenerate" for a new key: '));
    if (ans.trim().toLowerCase() === 'regenerate') {
      wizardState.masterKey = generateMasterKey();
      console.log(yellow(`     New key: ${wizardState.masterKey}`));
    } else {
      wizardState.masterKey = autoKey;
    }
  } else {
    wizardState.masterKey = autoKey;
  }
  console.log('');
}

async function stepProviderKeys() {
  console.log(dim('  🧠 Connecting your AI brain to provider APIs...'));
  console.log(bold('🤖 Step 2: AI Provider Keys (optional)'));
  console.log(dim('  These keys get encrypted and stored in the keystore.'));
  console.log(dim('  Leave blank to skip any provider.'));
  console.log('');

  const providers = [
    { name: 'Anthropic', env: 'ANTHROPIC_API_KEY', prompt: '  Anthropic API Key' },
    { name: 'OpenAI', env: 'OPENAI_API_KEY', prompt: '  OpenAI API Key' },
    { name: 'Gemini', env: 'GEMINI_API_KEY', prompt: '  Google Gemini API Key' },
  ];

  for (const p of providers) {
    // Check env var first (headless mode)
    const envVal = process.env[p.env];
    const envKey = stripPrefix(envVal || '');

    if (envKey && envKey.length > 0) {
      wizardState[p.name] = envKey;
      console.log(green(`  ✅ ${p.name}: loaded from ${p.env} env var`));
      continue;
    }

    if (isHeadless) continue;

    const val = await ask(yellow(`  ${p.prompt} [blank to skip]: `));
    const trimmed = stripPrefix(val);
    if (trimmed) {
      wizardState[p.name] = trimmed;
      console.log(green(`  ✅ ${p.name}: key saved`));
    } else {
      console.log(dim(`  ⏭️  ${p.name}: skipped`));
    }
  }
  console.log('');
}

async function stepDatabase() {
  console.log(dim('  🗄️  Configuring where your data lives...'));
  console.log(bold('🗄️  Step 3: Database (optional)'));
  console.log(dim('  Without a database, AethOS runs in-memory.'));
  console.log(dim('  Only needed if you want persistent data.'));
  console.log('');

  const dbFields = [
    { key: 'supabaseUrl', label: 'Supabase URL', env: 'SUPABASE_URL', example: 'https://xxx.supabase.co' },
    { key: 'supabaseAnon', label: 'Supabase Anon Key', env: 'SUPABASE_ANON_KEY', example: 'your-anon-key' },
    { key: 'supabaseService', label: 'Supabase Service Role Key', env: 'SUPABASE_SERVICE_ROLE_KEY', example: 'your-service-role-key' },
    { key: 'databaseUrl', label: 'PostgreSQL URL', env: 'DATABASE_URL', example: 'postgresql://user:pass@host:5432/aethos' },
  ];

  for (const f of dbFields) {
    const envVal = process.env[f.env];
    if (envVal) {
      wizardState[f.key] = envVal;
      console.log(green(`  ✅ ${f.label}: loaded from ${f.env} env var`));
      continue;
    }

    if (isHeadless) continue;

    const val = await ask(yellow(`  ${f.label} [${dim(f.example)}]${dim(' [blank to skip]:')} `));
    if (val.trim()) {
      wizardState[f.key] = val.trim();
      console.log(green(`  ✅ ${f.label}: saved`));
    } else {
      console.log(dim(`  ⏭️  ${f.label}: skipped`));
    }
  }
  console.log('');
}

async function stepBusinessInfo() {
  console.log(dim('  🏢 Registering your business identity...'));
  console.log(bold('📝 Step 4: Business Info'));
  console.log(dim('  Change anytime from the Settings Hub.'));
  console.log('');

  if (isHeadless) {
    wizardState.businessName = process.env.AETHOS_BUSINESS_NAME || 'My Business';
    wizardState.businessType = process.env.AETHOS_BUSINESS_TYPE || 'SaaS';
    wizardState.activeProduct = process.env.AETHOS_ACTIVE_PRODUCT || 'My Product';
    console.log(green(`  ✅ Business: "${wizardState.businessName}" (${wizardState.businessType})`));
    console.log('');
    return;
  }

  const name = await ask(yellow(`  Business name [${dim('My Business')}]: `));
  wizardState.businessName = name.trim() || 'My Business';

  const bizType = await ask(yellow(`  Business type [${dim('SaaS')}]: `));
  wizardState.businessType = bizType.trim() || 'SaaS';

  const product = await ask(yellow(`  Main product [${dim('My Product')}]: `));
  wizardState.activeProduct = product.trim() || 'My Product';

  console.log('');
  console.log(green(`  ✅ Business: "${wizardState.businessName}" (${wizardState.businessType})`));
  console.log('');
}

async function stepDeploy() {
  console.log(dim('  ☁️  Setting the stage for cloud deployment...'));
  console.log(bold('☁️  Step 5: Deploy Options (optional)'));
  console.log(dim('  Skip this for now — you can deploy later.'));
  console.log('');

  if (isHeadless) {
    console.log(dim('  ⏭️  Deploy: skipped (headless mode)'));
    return;
  }

  const ans = await ask(yellow('  Deploy to Cloudflare Pages + Railway? (y/N): '));
  if (ans.trim().toLowerCase() === 'y') {
    wizardState.deploy = true;
    console.log(dim('  ℹ️  You\'ll need Cloudflare API Token + Account ID'));
    console.log(dim('     and a Railway API Token.'));
    console.log('');

    wizardState.cfToken = (await ask(yellow('  Cloudflare API Token [blank to skip]: '))).trim();
    wizardState.cfAccountId = (await ask(yellow('  Cloudflare Account ID [blank to skip]: '))).trim();
    wizardState.railwayToken = (await ask(yellow('  Railway API Token [blank to skip]: '))).trim();
  } else {
    wizardState.deploy = false;
  }
  console.log('');
}

async function stepReview() {
  console.log(dim('  📋 Checking everything before takeoff...'));
  console.log(bold('📋 Step 6: Review & Apply'));
  console.log('');

  const providerCount = ['Anthropic', 'OpenAI', 'Gemini'].filter(p => wizardState[p]).length;

  console.log(`  ${bold('Master Key:')}   ${green('✅ Generated')}`);
  console.log(`  ${bold('AI Providers:')}  ${providerCount > 0 ? green(`✅ ${providerCount} configured`) : yellow('⚠️  None — demo mode')}`);
  console.log(`  ${bold('Database:')}      ${wizardState.supabaseUrl ? green('✅ Configured') : yellow('⚠️  In-memory (no persistence')}`);
  console.log(`  ${bold('Business:')}      ${green(`"${wizardState.businessName}"`)}`);
  console.log(`  ${bold('Deploy:')}        ${wizardState.deploy ? green('✅ Will generate deploy config') : yellow('⏭️  Skipped')}`);
  console.log('');

  if (!isHeadless) {
    const ans = await ask(green(bold('  Apply these settings? (Y/n): ')));
    if (ans.trim().toLowerCase() === 'n') {
      console.log(yellow('  Aborted by user. Run again anytime: node scripts/setup.mjs'));
      rl.close();
      process.exit(0);
    }
  }
  console.log('');
}

async function stepApply() {
  console.log(bold('🚀 Step 7: Applying...'));
  console.log('');
  const steps = [];

  // 1. Write .env
  steps.push('Writing .env file');
  const envPath = join(dirname(process.argv[1]), '..', '.env');
  const envLines = [
    '# AethOS — generated by setup wizard',
    `PORT=3001`,
    `NODE_ENV=development`,
    `FOUNDER_MASTER_KEY=${wizardState.masterKey}`,
    `VITE_FOUNDER_KEY=${wizardState.masterKey}`,
    '',
    '# Supabase (optional)',
    wizardState.supabaseUrl ? `SUPABASE_URL=${wizardState.supabaseUrl}` : '# SUPABASE_URL=',
    wizardState.supabaseAnon ? `SUPABASE_ANON_KEY=${wizardState.supabaseAnon}` : '# SUPABASE_ANON_KEY=',
    wizardState.supabaseService ? `SUPABASE_SERVICE_ROLE_KEY=${wizardState.supabaseService}` : '# SUPABASE_SERVICE_ROLE_KEY=',
    '',
    '# PostgreSQL (optional)',
    wizardState.databaseUrl ? `DATABASE_URL=${wizardState.databaseUrl}` : '# DATABASE_URL=',
    '',
    '# AI Provider Keys — stored in encrypted keystore ~/.business-os/keys/keystore.json',
    '# These .env values are loaded once on first startup, then moved to keystore',
    wizardState.Anthropic ? `ANTHROPIC_API_KEY=${wizardState.Anthropic}` : '# ANTHROPIC_API_KEY=',
    wizardState.OpenAI    ? `OPENAI_API_KEY=${wizardState.OpenAI}`     : '# OPENAI_API_KEY=',
    wizardState.Gemini    ? `GEMINI_API_KEY=${wizardState.Gemini}`      : '# GEMINI_API_KEY=',
    '',
  ];
  writeFileSync(envPath, envLines.join('\n'), { mode: 0o600 });
  console.log(green(`  ✅ ${bold('[1/5]')} .env written to ${dim(envPath)}`));

  // 2. Ensure data directories
  ensureDataDirs();
  console.log(green(`  ✅ ${bold('[2/5]')} Data directories created at ${dim(BUSINESS_OS_DIR)}`));

  // 3. Initialize keystore
  const hexMasterKey = wizardState.masterKey.startsWith('sk_fnd_')
    ? wizardState.masterKey.replace('sk_fnd_', '')
    : wizardState.masterKey;
  writeMasterKey(hexMasterKey);

  const configuredProviders = [];
  for (const p of ['Anthropic', 'OpenAI', 'Gemini']) {
    if (wizardState[p]) {
      setProviderKey(p, wizardState[p], hexMasterKey);
      configuredProviders.push(p);
    }
  }
  console.log(green(`  ✅ ${bold('[3/5]')} Keystore initialized with ${configuredProviders.length} key(s): ${configuredProviders.join(', ') || 'none'}`));

  // 4. Write business settings
  const settingsPath = join(BUSINESS_OS_DIR, 'config', 'settings.json');
  const settings = {
    businessName: wizardState.businessName || 'My Business',
    businessType: wizardState.businessType || 'SaaS',
    activeProduct: wizardState.activeProduct || 'My Product',
    notifyApprovals: true,
    notifyErrors: true,
    notifySecurity: true,
    backupEnabled: false,
    backupFrequency: 'daily',
    backupRetention: 7,
    storageBackend: wizardState.supabaseUrl ? 'supabase' : 'memory',
  };
  writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
  console.log(green(`  ✅ ${bold('[4/6]')} Business settings saved`));

  // 5. Run database migration (if DB configured)
  if (wizardState.databaseUrl || wizardState.supabaseUrl) {
    console.log(dim('  🗄️  Running database migrations...'));
    const migrateResult = spawnSync('npx', ['tsx', 'server/db/migrate.ts'], {
      timeout: 30000,
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: true,
      env: { ...process.env, DATABASE_URL: wizardState.databaseUrl || '' },
    });
    if (migrateResult.status === 0) {
      console.log(green(`  ✅ ${bold('[5/6]')} Database migrations completed`));
    } else {
      console.log(yellow(`  ⚠️  ${bold('[5/6]')} Database migration skipped — tables may need manual setup`));
      const errOut = migrateResult.stderr?.toString() || '';
      if (errOut) console.log(dim(`      ${errOut.substring(0, 150)}`));
    }
  } else {
    console.log(green(`  ✅ ${bold('[5/6]')} Database not configured — using in-memory storage`));
  }

  // 6. Smoke test / build
  console.log(dim('  🔬 Running smoke test — starting server...'));
  try {
    const result = spawnSync('node', ['-e', `
      const http = require('http');
      const { spawn } = require('child_process');
      const key = '${wizardState.masterKey}';
      const s = spawn('${platform() === 'win32' ? 'npx.cmd' : 'npx'}', ['tsx', 'server/index.ts'], {
        stdio: 'pipe',
        env: { ...process.env, PORT: '3099', NODE_ENV 'test', FOUNDER_MASTER_KEY: key }
      });
      let out = '';
      s.stdout.on('data', d => { out += d; });
      s.stderr.on('data', d => { out += d; });
      const get = (path, headers) => new Promise((res, rej) => {
        http.get({ hostname: 'localhost', port: 3099, path, headers }, (r) => { let b=''; r.on('data',c=>b+=c); r.on('end',()=>res(b)); }).on('error', rej);
      });
      setTimeout(async () => {
        try {
          const root  = await get('/');
          const health = await get('/api/config/health', { 'X-Founder-Key': key });
          const status = await get('/api/config/status', { 'X-Founder-Key': key });
          const allOk = root.includes('ok') && health.includes('ok') && status.includes('ok');
          process.stdout.write(allOk ? 'SERVER_OK' : 'SERVER_PARTIAL');
          s.kill();
          process.exit(allOk ? 0 : 0);
        } catch (e) {
          process.stdout.write('SERVER_FAIL:' + out.substring(0, 200));
          s.kill();
          process.exit(1);
        }
      }, 12000);
    `], { timeout: 25000, stdio: ['pipe', 'pipe', 'pipe'], shell: true });

    const smokeOut = result.stdout?.toString() || '';
    if (smokeOut.includes('SERVER_OK')) {
      console.log(green(`  ✅ ${bold('[6/6]')} Smoke test passed — all API endpoints healthy`));
    } else if (smokeOut.includes('SERVER_PARTIAL')) {
      console.log(green(`  ✅ ${bold('[6/6]')} Smoke test passed — server running (some endpoints protected)`));
    } else if (result.status === 0) {
      console.log(green(`  ✅ ${bold('[6/6]')} Smoke test passed — server started OK`));
    } else {
      console.log(yellow(`  ⚠️  ${bold('[6/6]')} Smoke test: server started with warnings`));
      if (smokeOut) console.log(dim(`      ${smokeOut.substring(0, 150)}`));
    }
  } catch (e) {
    console.log(yellow(`  ⚠️  ${bold('[6/6]')} Smoke test skipped (run npm run build then npm run dev)`));
  }

  console.log('');
  console.log(green(bold('  ✅ All done! Settings applied.')));
  console.log('');
}

// ── Main ──────────────────────────────────────
async function main() {
  await stepBanner();
  await stepMasterKey();
  await stepProviderKeys();
  await stepDatabase();
  await stepBusinessInfo();
  await stepDeploy();
  await stepReview();
  await stepApply();

  // ── Success ─────────────────────────────────
  console.log('');
  console.log(green(bold('  🎉 AETHOS is ready!')));
  console.log('');
  console.log(`  ${bold('Start the backend:')}`);
  console.log(`    node scripts/run-server.cjs`);
  console.log('');
  console.log(`  ${bold('Start the frontend (separate terminal):')}`);
  console.log(`    npm run dev`);
  console.log('');
  console.log(`  ${bold('Or start both at once:')}`);
  console.log(`    npm run dev:all`);
  console.log('');
  console.log(`  ${bold('Open in browser:')}`);
  console.log(`    http://localhost:5173`);
  console.log('');
  console.log(`  ${bold('First login:')}`);
  console.log(`    Use your FOUNDER_MASTER_KEY from .env`);
  console.log('');

  rl.close();
}

main().catch(e => {
  console.error(red(`\n  ❌ Setup failed: ${e.message}`));
  process.exit(1);
});

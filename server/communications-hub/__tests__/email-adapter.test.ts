// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { EmailAdapter, EmailConfigSchema, type SendEmailInput } from '../email-adapter';

function makeInput(overrides: Partial<SendEmailInput> = {}): SendEmailInput {
  return { to: 'user@example.com', subject: 'Test', body: 'Hello', contentType: 'text/plain', ...overrides } as SendEmailInput;
}

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV };
  delete process.env.EMAIL_FROM_ADDRESS;
  delete process.env.EMAIL_PROVIDER;
  delete process.env.GMAIL_ACCESS_TOKEN;
  delete process.env.GMAIL_REFRESH_TOKEN;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.EMAIL_FROM_NAME;
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

function mockGmailFetch(ok: boolean, body: Record<string, unknown>, status = 200): void {
  globalThis.fetch = async () =>
    ({
      ok,
      status,
      json: async () => body,
      statusText: status === 401 ? 'Unauthorized' : 'OK',
    }) as Response;
}

describe('EmailConfigSchema', () => {
  it('accepts a valid email', () => {
    const result = EmailConfigSchema.parse({ fromAddress: 'admin@example.com' });
    expect(result.fromAddress).toBe('admin@example.com');
  });

  it('accepts empty string as fromAddress', () => {
    const result = EmailConfigSchema.parse({ fromAddress: '' });
    expect(result.fromAddress).toBe('');
  });

  it('rejects an invalid email string', () => {
    expect(() => EmailConfigSchema.parse({ fromAddress: 'not-an-email' })).toThrow('Invalid email');
  });

  it('rejects missing @ symbol', () => {
    expect(() => EmailConfigSchema.parse({ fromAddress: 'userexample.com' })).toThrow('Invalid email');
  });

  it('rejects domain without dot', () => {
    expect(() => EmailConfigSchema.parse({ fromAddress: 'user@example' })).toThrow('Invalid email');
  });

  it('rejects empty local part', () => {
    expect(() => EmailConfigSchema.parse({ fromAddress: '@example.com' })).toThrow('Invalid email');
  });

  it('defaults fromAddress to empty string when undefined', () => {
    const result = EmailConfigSchema.parse({});
    expect(result.fromAddress).toBe('');
  });

  it('applies all defaults when no config given', () => {
    const result = EmailConfigSchema.parse({});
    expect(result.provider).toBe('gmail');
    expect(result.smtpPort).toBe(587);
    expect(result.fromName).toBe('Business OS');
  });

  it('accepts valid email with subdomain', () => {
    const result = EmailConfigSchema.parse({ fromAddress: 'user@sub.example.com' });
    expect(result.fromAddress).toBe('user@sub.example.com');
  });

  it('accepts email with plus sign', () => {
    const result = EmailConfigSchema.parse({ fromAddress: 'user+tag@example.com' });
    expect(result.fromAddress).toBe('user+tag@example.com');
  });
});

describe('EmailAdapter constructor - no env vars set', () => {
  it('does not crash when EMAIL_FROM_ADDRESS is missing', () => {
    const adapter = new EmailAdapter();
    const config = adapter.getConfig();
    expect(config.fromAddress).toBe('');
  });

  it('does not crash when all env vars are missing', () => {
    const adapter = new EmailAdapter();
    const config = adapter.getConfig();
    expect(config.fromAddress).toBe('');
    expect(config.provider).toBe('gmail');
    expect(config.gmailAccessToken).toBe('');
    expect(config.smtpHost).toBe('');
    expect(config.smtpPort).toBe(587);
    expect(config.fromName).toBe('Business OS');
  });
});

describe('EmailAdapter constructor - env vars set', () => {
  it('loads EMAIL_FROM_ADDRESS when set to valid email', () => {
    process.env.EMAIL_FROM_ADDRESS = 'ceo@business-os.com';
    const adapter = new EmailAdapter();
    expect(adapter.getConfig().fromAddress).toBe('ceo@business-os.com');
  });

  it('loads EMAIL_FROM_ADDRESS when set to empty string (still works)', () => {
    process.env.EMAIL_FROM_ADDRESS = '';
    const adapter = new EmailAdapter();
    expect(adapter.getConfig().fromAddress).toBe('');
  });

  it('crashes when EMAIL_FROM_ADDRESS is set to an invalid email', () => {
    process.env.EMAIL_FROM_ADDRESS = 'complete-garbage';
    expect(() => new EmailAdapter()).toThrow('Invalid email');
  });

  it('crashes when email is almost valid but missing TLD', () => {
    process.env.EMAIL_FROM_ADDRESS = 'user@example';
    expect(() => new EmailAdapter()).toThrow('Invalid email');
  });

  it('loads all email env vars correctly', () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@business-os.com';
    process.env.EMAIL_FROM_NAME = 'Business OS Test';
    process.env.EMAIL_PROVIDER = 'smtp';
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '465';
    process.env.SMTP_USER = 'smtp-user';
    process.env.SMTP_PASS = 'smtp-pass';
    process.env.GMAIL_ACCESS_TOKEN = 'fake-token';
    process.env.GMAIL_REFRESH_TOKEN = 'fake-refresh';

    const adapter = new EmailAdapter();
    const config = adapter.getConfig();

    expect(config.fromAddress).toBe('test@business-os.com');
    expect(config.fromName).toBe('Business OS Test');
    expect(config.provider).toBe('smtp');
    expect(config.smtpHost).toBe('smtp.example.com');
    expect(config.smtpPort).toBe(465);
    expect(config.smtpUser).toBe('smtp-user');
    expect(config.smtpPass).toBe('smtp-pass');
    expect(config.gmailAccessToken).toBe('fake-token');
    expect(config.gmailRefreshToken).toBe('fake-refresh');
  });
});

describe('EmailAdapter constructor - config override', () => {
  it('passing config overrides env vars', () => {
    process.env.EMAIL_FROM_ADDRESS = 'env@example.com';
    const adapter = new EmailAdapter({ fromAddress: 'override@example.com' });
    expect(adapter.getConfig().fromAddress).toBe('override@example.com');
  });

  it('passing partial config merges with env defaults', () => {
    process.env.EMAIL_FROM_ADDRESS = 'env@example.com';
    process.env.EMAIL_FROM_NAME = 'Env Name';
    const adapter = new EmailAdapter({ provider: 'smtp' });
    const config = adapter.getConfig();
    expect(config.fromAddress).toBe('env@example.com');
    expect(config.fromName).toBe('Env Name');
    expect(config.provider).toBe('smtp');
  });
});

describe('EmailAdapter.sendEmail edge cases', () => {
  it('returns error when fromAddress is empty', async () => {
    const adapter = new EmailAdapter();
    const result = await adapter.sendEmail(makeInput());
    expect(result.success).toBe(false);
    expect(result.error).toContain('EMAIL_FROM_ADDRESS');
  });

  it('returns error when no provider is configured', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    const adapter = new EmailAdapter();
    const result = await adapter.sendEmail(makeInput());
    expect(result.success).toBe(false);
    expect(result.error).toContain('No email provider configured');
  });

  it('returns SMTP not available when provider is smtp without nodemailer', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    process.env.EMAIL_PROVIDER = 'smtp';
    process.env.SMTP_HOST = 'smtp.example.com';
    const adapter = new EmailAdapter();
    const result = await adapter.sendEmail(makeInput());
    expect(result.success).toBe(false);
    expect(result.error).toContain('SMTP not available');
  });

  it('rejects invalid to address', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    process.env.GMAIL_ACCESS_TOKEN = 'fake-token';
    const adapter = new EmailAdapter();
    expect(
      adapter.sendEmail(makeInput({ to: 'not-an-email' }))
    ).rejects.toThrow();
  });

  it('rejects empty subject', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    const adapter = new EmailAdapter();
    expect(
      adapter.sendEmail(makeInput({ subject: '' }))
    ).rejects.toThrow();
  });

  it('rejects empty body', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    const adapter = new EmailAdapter();
    expect(
      adapter.sendEmail(makeInput({ body: '' }))
    ).rejects.toThrow();
  });

  it('rejects subject over 998 chars', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    const adapter = new EmailAdapter();
    expect(
      adapter.sendEmail(makeInput({ subject: 'x'.repeat(999) }))
    ).rejects.toThrow();
  });

  it('rejects invalid cc email', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    const adapter = new EmailAdapter();
    expect(
      adapter.sendEmail(makeInput({ cc: 'bad-email' }))
    ).rejects.toThrow();
  });

  it('rejects invalid bcc email', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    const adapter = new EmailAdapter();
    expect(
      adapter.sendEmail(makeInput({ bcc: 'bad-email' }))
    ).rejects.toThrow();
  });
});

describe('EmailAdapter.sendEmail via Gmail API', () => {
  it('sends successfully and returns messageId', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    process.env.GMAIL_ACCESS_TOKEN = 'valid-token';
    mockGmailFetch(true, { id: 'abc123' });

    const adapter = new EmailAdapter();
    const result = await adapter.sendEmail(makeInput());
    expect(result.success).toBe(true);
    expect(result.messageId).toBe('abc123');
  });

  it('returns error on Gmail API 401', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    process.env.GMAIL_ACCESS_TOKEN = 'expired-token';
    mockGmailFetch(false, { error: { message: 'Invalid credentials' } }, 401);

    const adapter = new EmailAdapter();
    const result = await adapter.sendEmail(makeInput());
    expect(result.success).toBe(false);
    expect(result.error).toContain('Invalid credentials');
  });

  it('returns error on Gmail API 403', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    process.env.GMAIL_ACCESS_TOKEN = 'no-permission';
    mockGmailFetch(false, { error: { message: 'Access denied' } }, 403);

    const adapter = new EmailAdapter();
    const result = await adapter.sendEmail(makeInput());
    expect(result.success).toBe(false);
    expect(result.error).toContain('Access denied');
  });

  it('handles Gmail API JSON parse error gracefully', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    process.env.GMAIL_ACCESS_TOKEN = 'bad-token';
    globalThis.fetch = async () =>
      ({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: async () => { throw new Error('JSON parse failed'); },
      }) as unknown as Response;

    const adapter = new EmailAdapter();
    const result = await adapter.sendEmail(makeInput());
    expect(result.success).toBe(false);
    expect(result.error).toContain('Internal Server Error');
  });

  it('handles network failure during Gmail API call', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    process.env.GMAIL_ACCESS_TOKEN = 'valid-token';
    globalThis.fetch = async () => { throw new Error('net::ERR_CONNECTION_REFUSED'); };

    const adapter = new EmailAdapter();
    const result = await adapter.sendEmail(makeInput());
    expect(result.success).toBe(false);
    expect(result.error).toContain('net::ERR_CONNECTION_REFUSED');
  });

  it('handles network timeout during Gmail API call', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    process.env.GMAIL_ACCESS_TOKEN = 'valid-token';
    globalThis.fetch = async () => { throw new Error('The operation was aborted'); };

    const adapter = new EmailAdapter();
    const result = await adapter.sendEmail(makeInput());
    expect(result.success).toBe(false);
    expect(result.error).toContain('aborted');
  });

  it('sends with cc and bcc headers', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    process.env.GMAIL_ACCESS_TOKEN = 'valid-token';
    mockGmailFetch(true, { id: 'email-1' });

    const adapter = new EmailAdapter();
    const result = await adapter.sendEmail(makeInput({ cc: 'cc@example.com', bcc: 'bcc@example.com' }));
    expect(result.success).toBe(true);
  });

  it('sends with contentType text/html', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    process.env.GMAIL_ACCESS_TOKEN = 'valid-token';
    mockGmailFetch(true, { id: 'html-email' });

    const adapter = new EmailAdapter();
    const result = await adapter.sendEmail(makeInput({ body: '<h1>Hello</h1>', contentType: 'text/html' }));
    expect(result.success).toBe(true);
    expect(result.messageId).toBe('html-email');
  });
});

describe('EmailAdapter email body format', () => {
  it('builds correctly formatted email without cc/bcc', () => {
    process.env.EMAIL_FROM_ADDRESS = 'sender@example.com';
    const adapter = new EmailAdapter();
    const body = (adapter as any).buildEmailBody('to@example.com', 'Test Subject', 'Hello World');

    expect(body).toContain('From: Business OS <sender@example.com>');
    expect(body).toContain('To: to@example.com');
    expect(body).toContain('Subject: Test Subject');
    expect(body).toContain('MIME-Version: 1.0');
    expect(body).toContain('Content-Type: text/plain; charset=UTF-8');
    expect(body).toContain('Hello World');
  });

  it('builds email with cc line', () => {
    process.env.EMAIL_FROM_ADDRESS = 'sender@example.com';
    const adapter = new EmailAdapter();
    const body = (adapter as any).buildEmailBody('to@example.com', 'Sub', 'Body', 'cc@example.com');

    expect(body).toContain('Cc: cc@example.com');
  });

  it('builds email with bcc line', () => {
    process.env.EMAIL_FROM_ADDRESS = 'sender@example.com';
    const adapter = new EmailAdapter();
    const body = (adapter as any).buildEmailBody('to@example.com', 'Sub', 'Body', undefined, 'bcc@example.com');

    expect(body).toContain('Bcc: bcc@example.com');
  });

  it('uses \r\n line endings', () => {
    process.env.EMAIL_FROM_ADDRESS = 'sender@example.com';
    const adapter = new EmailAdapter();
    const body = (adapter as any).buildEmailBody('to@example.com', 'Sub', 'Body');

    expect(body).toMatch(/\r\n/);
  });
});

describe('EmailAdapter real-world worst-case scenarios', () => {
  it('handles env var with spaces treated as invalid email', () => {
    process.env.EMAIL_FROM_ADDRESS = ' user@example.com ';
    expect(() => new EmailAdapter()).toThrow('Invalid email');
  });

  it('handles EMAIL_PROVIDER set to garbage value', () => {
    process.env.EMAIL_PROVIDER = 'garbage';
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    const adapter = new EmailAdapter();
    expect(adapter.getConfig().provider).toBe('gmail');
  });

  it('handles EMAIL_FROM_ADDRESS set to whitespace-only', () => {
    process.env.EMAIL_FROM_ADDRESS = '   ';
    expect(() => new EmailAdapter()).toThrow('Invalid email');
  });

  it('handles SMTP_PORT set to non-numeric string (falls back to default 587)', () => {
    process.env.SMTP_PORT = 'not-a-port';
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    const adapter = new EmailAdapter();
    expect(adapter.getConfig().smtpPort).toBe(587);
    expect(adapter.getConfig().fromAddress).toBe('test@example.com');
  });

  it('handles EMAIL_FROM_NAME with special characters', () => {
    process.env.EMAIL_FROM_NAME = 'Business OS <test>';
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    const adapter = new EmailAdapter();
    expect(adapter.getConfig().fromName).toBe('Business OS <test>');
  });

  it('handles extremely long email local part', () => {
    process.env.EMAIL_FROM_ADDRESS = `${'a'.repeat(64)}@example.com`;
    const adapter = new EmailAdapter();
    expect(adapter.getConfig().fromAddress).toBe(`${'a'.repeat(64)}@example.com`);
  });

  it('multiple adapters can be created independently', () => {
    process.env.EMAIL_FROM_ADDRESS = 'first@example.com';
    const a1 = new EmailAdapter();
    process.env.EMAIL_FROM_ADDRESS = 'second@example.com';
    const a2 = new EmailAdapter();

    expect(a1.getConfig().fromAddress).toBe('first@example.com');
    expect(a2.getConfig().fromAddress).toBe('second@example.com');
  });

  it('sendEmail without GMAIL_ACCESS_TOKEN falls through to no-provider error', async () => {
    process.env.EMAIL_FROM_ADDRESS = 'test@example.com';
    process.env.EMAIL_PROVIDER = 'gmail';
    const adapter = new EmailAdapter();
    const result = await adapter.sendEmail(makeInput());
    expect(result.success).toBe(false);
    expect(result.error).toContain('No email provider configured');
  });
});

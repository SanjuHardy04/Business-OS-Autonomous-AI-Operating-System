import { z } from 'zod';

export const EmailConfigSchema = z.object({
  provider: z.enum(['gmail', 'smtp']).default('gmail'),
  gmailAccessToken: z.string().default(''),
  gmailRefreshToken: z.string().default(''),
  smtpHost: z.string().default(''),
  smtpPort: z.number().int().default(587),
  smtpUser: z.string().default(''),
  smtpPass: z.string().default(''),
  fromAddress: z.string().email().or(z.literal('')).default(''),
  fromName: z.string().default('Business OS'),
});
export type EmailConfig = z.infer<typeof EmailConfigSchema>;

export const SendEmailInputSchema = z.object({
  to: z.string().email(),
  subject: z.string().min(1).max(998),
  body: z.string().min(1),
  cc: z.string().email().optional(),
  bcc: z.string().email().optional(),
  contentType: z.enum(['text/plain', 'text/html']).default('text/plain'),
});
export type SendEmailInput = z.infer<typeof SendEmailInputSchema>;

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export class EmailAdapter {
  private config: EmailConfig;

  constructor(config?: Partial<EmailConfig>) {
    const rawEmail = process.env.EMAIL_FROM_ADDRESS || '';
    if (!rawEmail) {
      console.warn('[email-adapter] EMAIL_FROM_ADDRESS not set — email sending will be disabled until configured');
    }
    const rawProvider = process.env.EMAIL_PROVIDER as string;
    const validProviders = ['gmail', 'smtp'] as const;
    const rawPort = parseInt(process.env.SMTP_PORT || '587', 10);
    this.config = EmailConfigSchema.parse({
      provider: validProviders.includes(rawProvider as 'gmail' | 'smtp') ? (rawProvider as 'gmail' | 'smtp') : 'gmail',
      gmailAccessToken: process.env.GMAIL_ACCESS_TOKEN || '',
      gmailRefreshToken: process.env.GMAIL_REFRESH_TOKEN || '',
      smtpHost: process.env.SMTP_HOST || '',
      smtpPort: isNaN(rawPort) ? 587 : rawPort,
      smtpUser: process.env.SMTP_USER || '',
      smtpPass: process.env.SMTP_PASS || '',
      fromAddress: rawEmail,
      fromName: process.env.EMAIL_FROM_NAME || 'Business OS',
      ...config,
    });
  }

  getConfig(): EmailConfig {
    return { ...this.config };
  }

  async sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
    const parsed = SendEmailInputSchema.parse(input);

    if (!this.config.fromAddress) {
      return { success: false, error: 'EMAIL_FROM_ADDRESS not configured. Set it in your .env file.' };
    }

    if (this.config.provider === 'gmail' && this.config.gmailAccessToken) {
      return this.sendViaGmailApi(parsed);
    }

    if (this.config.provider === 'smtp' && this.config.smtpHost) {
      return this.sendViaSmtp(parsed);
    }

    return { success: false, error: 'No email provider configured. Set GMAIL_ACCESS_TOKEN or SMTP_HOST env vars.' };
  }

  private buildEmailBody(to: string, subject: string, body: string, cc?: string, bcc?: string): string {
    const lines = [
      `From: ${this.config.fromName} <${this.config.fromAddress}>`,
      `To: ${to}`,
      cc ? `Cc: ${cc}` : '',
      bcc ? `Bcc: ${bcc}` : '',
      `Subject: ${subject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      '',
      body,
    ].filter(Boolean);
    return lines.join('\r\n');
  }

  private async sendViaGmailApi(input: SendEmailInput): Promise<SendEmailResult> {
    try {
      const email = this.buildEmailBody(input.to, input.subject, input.body, input.cc, input.bcc);
      const encoded = Buffer.from(email).toString('base64url');

      const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.config.gmailAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw: encoded }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: { message: res.statusText } })) as Record<string, any>;
        return { success: false, error: err.error?.message || `Gmail API error: ${res.status}` };
      }

      const data = await res.json() as { id?: string };
      return { success: true, messageId: data.id };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Gmail API request failed' };
    }
  }

  private async sendViaSmtp(input: SendEmailInput): Promise<SendEmailResult> {
    return { success: false, error: 'SMTP not available without nodemailer. Use Gmail API provider or run: bun add nodemailer' };
  }
}

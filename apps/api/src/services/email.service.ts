import nodemailer, { type Transporter } from 'nodemailer';
import type { Config } from '../config';

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

type EmailTransport = Pick<Transporter, 'sendMail'>;

export function createEmailService(config: Config, injectedTransport?: EmailTransport) {
  let transport: EmailTransport | undefined = injectedTransport;

  if (!transport && config.nodeEnv === 'production') {
    transport = nodemailer.createTransport({
      host: 'smtp-relay.brevo.com',
      port: 587,
      secure: false,
      auth: {
        user: config.email.brevoSmtpUser,
        pass: config.email.brevoSmtpKey,
      },
    });
  }

  return {
    async sendEmail(message: EmailMessage): Promise<void> {
      if (transport) {
        await transport.sendMail({
          from: config.email.from,
          ...message,
        });
        return;
      }

      if (config.nodeEnv === 'development') {
        console.info('[Email: development mode]', {
          from: config.email.from ?? 'noreply@localhost',
          subject: message.subject,
          delivery: 'skipped_in_development',
          bodyRedacted: true,
        });
        return;
      }

      throw new Error('Email transport is not configured.');
    },
  };
}

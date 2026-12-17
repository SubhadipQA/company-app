import nodemailer from 'nodemailer';

import { env } from '../../env.js';

export interface MailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface MailMessage {
  to: string[];
  cc?: string[];
  subject: string;
  text: string;
  replyTo?: string;
  attachments?: MailAttachment[];
}

const transport =
  env.NODE_ENV === 'test'
    ? nodemailer.createTransport({ jsonTransport: true })
    : nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      });

export async function sendMail(message: MailMessage): Promise<void> {
  await transport.sendMail({
    from: { name: env.MAIL_FROM_NAME, address: env.MAIL_FROM_ADDRESS },
    to: message.to,
    cc: message.cc && message.cc.length > 0 ? message.cc : undefined,
    subject: message.subject,
    text: message.text,
    replyTo: message.replyTo,
    attachments: message.attachments,
  });
}

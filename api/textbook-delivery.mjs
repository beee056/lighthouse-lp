import nodemailer from 'nodemailer';
import { createHandler } from './_lib/textbook-delivery.mjs';

const { env } = process;

const mailer = nodemailer.createTransport({
  host: env.SMTP_HOST || 'smtp.lolipop.jp',
  port: Number(env.SMTP_PORT || 465),
  secure: true,
  auth: { user: env.SMTP_USER || 'info@p-quest.com', pass: env.SMTP_PASSWORD },
  connectionTimeout: 8000,
  greetingTimeout: 8000,
  socketTimeout: 10000,
});

const handle = createHandler({ env, sendMail: (message) => mailer.sendMail(message) });

export default { fetch: handle };

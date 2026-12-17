import nodemailer, { type Transporter } from "nodemailer";
import { env } from "./env";

/**
 * Transactional email (verification, password reset) via any SMTP provider
 * (Resend, Postmark, SES, Mailgun, Gmail SMTP...). Configure SMTP_URL and MAIL_FROM.
 * Without SMTP_URL, messages are logged to the server console (development).
 */
let transport: Transporter | null = null;

export const mailerConfigured = () => Boolean(process.env.SMTP_URL);

export async function sendSystemEmail(to: string, subject: string, text: string) {
  if (!mailerConfigured()) {
    console.info(`[mail:dev] to=${to} subject="${subject}"\n${text}`);
    return;
  }
  transport ??= nodemailer.createTransport(process.env.SMTP_URL);
  await transport.sendMail({ from: process.env.MAIL_FROM ?? `HireReach <no-reply@${new URL(env.appUrl).hostname}>`, to, subject, text });
}

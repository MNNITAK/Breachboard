import nodemailer, { Transporter } from "nodemailer";
import { config } from "../config.js";

interface EmailOptions {
  to: string;
  subject: string;
  text: string;
}

export class EmailNotConfiguredError extends Error {
  constructor() {
    super("Email is not configured: set EMAIL_USER and EMAIL_PASS (Gmail), or SMTP_HOST and EMAIL_FROM");
  }
}

let transporter: Transporter | null = null;

function buildTransport(): Transporter {
  const auth = config.emailUser && config.emailPass ? { user: config.emailUser, pass: config.emailPass } : undefined;
  const timeouts = { connectionTimeout: 10_000, socketTimeout: 15_000 };
  if (config.smtpHost) {
    return nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpSecure,
      auth,
      ...timeouts,
    });
  }
  return nodemailer.createTransport({ service: "Gmail", auth, ...timeouts });
}

export const sendEmail = async ({ to, subject, text }: EmailOptions): Promise<void> => {
  const gmailReady = Boolean(config.emailUser && config.emailPass);
  const smtpReady = Boolean(config.smtpHost && config.emailFrom);
  if (!gmailReady && !smtpReady) {
    throw new EmailNotConfiguredError();
  }
  transporter ??= buildTransport();
  await transporter.sendMail({ from: config.emailFrom || config.emailUser, to, subject, text });
};

// Central configuration. Importing this module loads .env first, so every
// other module reads settings from here instead of process.env.
import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(
      `Missing required environment variable ${name}. Copy .env.example to .env and set it.`
    );
  }
  return value;
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be an integer between 1 and 65535, got "${raw}"`);
  }
  return port;
}

const jwtSecret = required("JWT_SECRET");
if (jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters long.");
}

export const config = {
  jwtSecret,
  mongoUrl: required("MONGODB_URL"),
  port: parsePort(process.env.PORT, 4000),
  corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:3000,http://localhost:3001")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  // Email credentials are only needed when an OTP is actually sent, so the
  // service can start (and be health-checked) without them.
  emailUser: process.env.EMAIL_USER ?? "",
  emailPass: process.env.EMAIL_PASS ?? "",
  // Optional: send through any SMTP server instead of Gmail (also used with a
  // local mail catcher in development). Credentials are optional in this mode.
  smtpHost: process.env.SMTP_HOST ?? "",
  smtpPort: parsePort(process.env.SMTP_PORT, 587),
  smtpSecure: process.env.SMTP_SECURE === "true",
  emailFrom: process.env.EMAIL_FROM ?? process.env.EMAIL_USER ?? "",
} as const;

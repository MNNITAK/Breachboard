import crypto from "node:crypto";

export const OTP_TTL_MS = 5 * 60 * 1000;
export const MAX_OTP_ATTEMPTS = 5;

/** Six-digit one-time code from the OS CSPRNG. */
export const generateOtp = (): string => crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");

export const hashOtp = (otp: string): string =>
  crypto.createHash("sha256").update(otp).digest("hex");

/** Compare a submitted code against a stored hash in constant time. */
export const otpMatches = (submittedOtp: string, storedHash: string): boolean => {
  const submitted = Buffer.from(hashOtp(submittedOtp), "hex");
  const stored = Buffer.from(storedHash, "hex");
  if (submitted.length !== stored.length) return false;
  return crypto.timingSafeEqual(submitted, stored);
};

/** Short uppercase code that employees use to join a company. */
export const generateCompanyCode = (): string =>
  crypto.randomBytes(4).toString("hex").slice(0, 6).toUpperCase();

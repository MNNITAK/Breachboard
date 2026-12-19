const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Returns the normalised email, or null if the value is not a plausible address. */
export const parseEmail = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return null;
  return email;
};

/** Returns the trimmed string, or null if it is missing, empty or too long. */
export const parseText = (value: unknown, maxLength = 200): string | null => {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text.length === 0 || text.length > maxLength) return null;
  return text;
};

export const parseOtp = (value: unknown): string | null =>
  typeof value === "string" && /^\d{6}$/.test(value.trim()) ? value.trim() : null;

export type Role = "owner" | "employee";

export interface VerifyOtpPayload {
  email: string;
  otp: string;
  role: Role;
  name?: string;
  companyName?: string;
  referralCode?: string;
}

/** Signup details carried from the form to the OTP step. Kept out of the URL. */
export type PendingSignup = Omit<VerifyOtpPayload, "otp">;

export type ApiResult<T> = { ok: true; data: T } | { ok: false; message: string };

const BASE_URL = (
  process.env.NEXT_PUBLIC_AUTH_API_URL ?? "http://localhost:4000/auth"
).replace(/\/$/, "");

const PENDING_KEY = "insightx.pendingSignup";
const SESSION_KEY = "insightx.signedIn";

async function post<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return { ok: false, message: "Could not reach the sign-up service. Check your connection and try again." };
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Non-JSON body (for example a proxy error page); handled below.
  }

  if (!res.ok) {
    const message =
      data && typeof data === "object" && "message" in data && typeof data.message === "string"
        ? data.message
        : `Request failed (${res.status})`;
    return { ok: false, message };
  }
  return { ok: true, data: data as T };
}

export const requestOtp = (email: string) =>
  post<{ message: string }>("/request-otp", { email });

export const verifyOtp = (payload: VerifyOtpPayload) =>
  post<{ message: string; token: string; companyCode: string | null }>("/verify-otp", payload);

export const savePendingSignup = (signup: PendingSignup) =>
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(signup));

export const loadPendingSignup = (): PendingSignup | null => {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as PendingSignup) : null;
  } catch {
    return null;
  }
};

export const clearPendingSignup = () => sessionStorage.removeItem(PENDING_KEY);

export interface SignedInSummary {
  email: string;
  role: Role;
  companyCode: string | null;
}

export const saveSession = (token: string, summary: SignedInSummary) => {
  localStorage.setItem("token", token);
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(summary));
};

export const loadSignedInSummary = (): SignedInSummary | null => {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as SignedInSummary) : null;
  } catch {
    return null;
  }
};

export const signOut = () => {
  localStorage.removeItem("token");
  sessionStorage.removeItem(SESSION_KEY);
};

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  clearPendingSignup,
  loadPendingSignup,
  requestOtp,
  saveSession,
  verifyOtp,
  type PendingSignup,
} from "../lib/auth";

export default function OtpVerification() {
  const router = useRouter();
  // undefined: not read yet; null: nothing stored (page opened directly).
  const [signup, setSignup] = useState<PendingSignup | null | undefined>(undefined);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    // sessionStorage exists only in the browser, so it is read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSignup(loadPendingSignup());
  }, []);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signup || loading) return;
    setError(null);
    setNotice(null);
    setLoading(true);

    const result = await verifyOtp({ ...signup, otp });
    if (!result.ok) {
      setError(result.message);
      setLoading(false);
      return;
    }

    saveSession(result.data.token, {
      email: signup.email,
      role: signup.role,
      companyCode: result.data.companyCode,
    });
    clearPendingSignup();
    router.replace("/signed-in");
  };

  const handleResend = async () => {
    if (!signup || loading) return;
    setError(null);
    setNotice(null);
    setLoading(true);
    const result = await requestOtp(signup.email);
    setLoading(false);
    if (result.ok) setNotice("A new code is on its way.");
    else setError(result.message);
  };

  if (signup === undefined) return null;

  return (
    <div className="min-h-screen flex justify-center items-center bg-linear-to-br from-gray-900 via-gray-950 to-black text-white p-4">
      {signup === null ? (
        <div className="bg-gray-900/80 p-8 rounded-2xl shadow-lg space-y-4 w-full max-w-sm border border-gray-800 text-center">
          <h1 className="text-2xl font-bold">Nothing to verify</h1>
          <p className="text-gray-300">Start from the sign-up form to get a code.</p>
          <Link href="/" className="inline-block text-indigo-400 hover:text-indigo-300 underline">
            Go to sign up
          </Link>
        </div>
      ) : (
        <form
          onSubmit={handleVerify}
          className="bg-gray-900/80 p-8 rounded-2xl shadow-lg space-y-5 w-full max-w-sm border border-gray-800"
        >
          <h1 className="text-2xl font-bold text-center">Enter your code</h1>
          <p className="text-sm text-gray-300 text-center">
            We emailed a 6-digit code to <span className="font-semibold">{signup.email}</span>.
          </p>

          <label className="block space-y-1">
            <span className="text-sm text-gray-300">Verification code</span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              className="w-full p-3 rounded bg-gray-800 border border-gray-700 text-center tracking-widest"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
            />
          </label>

          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="text-sm text-green-400">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || otp.length !== 6}
            className="w-full bg-green-600 hover:bg-green-700 transition p-3 rounded font-semibold disabled:opacity-50"
          >
            {loading ? "Checking…" : "Verify code"}
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={loading}
            className="w-full text-sm text-indigo-400 hover:text-indigo-300 underline disabled:opacity-50"
          >
            Send a new code
          </button>
        </form>
      )}
    </div>
  );
}

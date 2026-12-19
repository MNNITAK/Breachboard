"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { requestOtp, savePendingSignup, type Role } from "./lib/auth";

const inputClass = "w-full p-3 rounded bg-gray-800 border border-gray-700";

export default function Signup() {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("owner");
  const [companyName, setCompanyName] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);

    const cleanEmail = email.trim();
    const result = await requestOtp(cleanEmail);
    if (!result.ok) {
      setError(result.message);
      setLoading(false);
      return;
    }

    savePendingSignup({
      email: cleanEmail,
      name: name.trim(),
      role,
      ...(role === "owner"
        ? { companyName: companyName.trim() }
        : { referralCode: referralCode.trim() }),
    });
    router.push("/otp-verification");
  };

  return (
    <div className="min-h-screen flex justify-center items-center bg-linear-to-br from-gray-900 via-gray-950 to-black text-white p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-gray-900/80 p-8 rounded-2xl shadow-lg space-y-5 w-full max-w-sm border border-gray-800"
      >
        <h1 className="text-2xl font-bold text-center">Sign up</h1>

        <label className="block space-y-1">
          <span className="text-sm text-gray-300">Full name</span>
          <input
            type="text"
            required
            maxLength={200}
            autoComplete="name"
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm text-gray-300">Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            className={inputClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm text-gray-300">I am signing up as</span>
          <select
            className={inputClass}
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
          >
            <option value="owner">Company owner</option>
            <option value="employee">Employee</option>
          </select>
        </label>

        {role === "owner" ? (
          <label className="block space-y-1">
            <span className="text-sm text-gray-300">Company name</span>
            <input
              type="text"
              required
              maxLength={200}
              autoComplete="organization"
              className={inputClass}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </label>
        ) : (
          <label className="block space-y-1">
            <span className="text-sm text-gray-300">Referral code from your company owner</span>
            <input
              type="text"
              required
              maxLength={20}
              className={inputClass}
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value)}
            />
          </label>
        )}

        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-indigo-600 hover:bg-indigo-700 transition p-3 rounded font-semibold disabled:opacity-50"
        >
          {loading ? "Sending code…" : "Email me a code"}
        </button>
      </form>
    </div>
  );
}

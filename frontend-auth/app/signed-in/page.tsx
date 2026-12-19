"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadSignedInSummary, signOut, type SignedInSummary } from "../lib/auth";

export default function SignedIn() {
  const router = useRouter();
  const [summary, setSummary] = useState<SignedInSummary | null | undefined>(undefined);

  useEffect(() => {
    // sessionStorage exists only in the browser, so it is read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSummary(loadSignedInSummary());
  }, []);

  if (summary === undefined) return null;

  const handleSignOut = () => {
    signOut();
    router.replace("/");
  };

  return (
    <div className="min-h-screen flex justify-center items-center bg-linear-to-br from-gray-900 via-gray-950 to-black text-white p-4">
      <div className="bg-gray-900/80 p-8 rounded-2xl shadow-lg space-y-4 w-full max-w-sm border border-gray-800 text-center">
        {summary === null ? (
          <>
            <h1 className="text-2xl font-bold">You are not signed in</h1>
            <Link href="/" className="inline-block text-indigo-400 hover:text-indigo-300 underline">
              Go to sign up
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold">Account created</h1>
            <p className="text-gray-300">
              You are signed in as <span className="font-semibold">{summary.email}</span>.
            </p>
            {summary.role === "owner" && summary.companyCode && (
              <p className="text-gray-300">
                Share this referral code with your employees so they can join:
                <span className="block mt-2 text-2xl font-mono tracking-widest text-white">
                  {summary.companyCode}
                </span>
              </p>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full bg-gray-700 hover:bg-gray-600 transition p-3 rounded font-semibold"
            >
              Sign out
            </button>
          </>
        )}
      </div>
    </div>
  );
}

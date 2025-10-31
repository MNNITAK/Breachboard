// src/controllers/authController.ts
import { Request, Response } from "express";
import { generateOtp, saveOtp, verifyOtp } from "../utils/otpStore";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";

import Owner from "../models/Owner";
import crypto from "crypto";

const JWT_SECRET = process.env.JWT_SECRET || "super_secret_key_dev";

// Simple in-memory mapping of owner email -> companyCode
// (Later this will be persisted in DB.)
export const ownerCompanyMap = new Map<string, string>();

/**
 * POST /auth/request-otp
 * body: { email }
 */
export const requestOtp = (req: Request, res: Response) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: "Email required" });

  const otp = generateOtp();
  saveOtp(email, otp);

  // TODO: replace console.log with actual SMS/email sender (Twilio / SendGrid)
  console.log(`📩 OTP for ${email}: ${otp}`);

  // To help frontend flows, we can return a gentle message only.
  return res.status(200).json({ message: "OTP sent successfully" });
};

/**
 * POST /auth/verify-otp
 * body: { email, otp, role? }
 *
 * role can be "owner" or "employee". For now we accept an optional role flag.
 * - If role === 'owner' and owner not registered, generate company code and return it.
 * - For employee, we expect client to have validated referral before OTP step (we'll add that later).
 */
export const verifyOtpCode = (req: Request, res: Response) => {
  const { email, otp, role } = req.body;
  if (!email || !otp) return res.status(400).json({ message: "Email and OTP required" });

  const isValid = verifyOtp(email, otp);
  if (!isValid) return res.status(401).json({ message: "Invalid or expired OTP" });

  // If owner role, ensure they have a company code
  let companyCode: string | null = null;
  if (role === "owner") {
    if (ownerCompanyMap.has(email)) {
      companyCode = ownerCompanyMap.get(email)!;
    } else {
      // Generate a short company code (6 chars)
      companyCode = uuidv4().replace(/-/g, "").slice(0, 6).toUpperCase();
      ownerCompanyMap.set(email, companyCode);
    }
  } else {
    // For employees, we don't create a company here.
    // Later we will verify referral code during request-otp or in a separate endpoint.
    companyCode = null;
  }

  // Issue JWT including role and (if available) companyCode
  const payload: any = { sub: email, role: role || "employee" };
  if (companyCode) payload.companyCode = companyCode;

  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: "1h" });

  // Return token and companyCode (companyCode may be null for employees)
  return res.status(200).json({
    message: "OTP verified",
    token,
    companyCode,
  });
};

/** Optional: an endpoint to inspect in-memory ownerCompanyMap for debugging.
 *  DO NOT expose this in production. You can remove it later.
 */
export const _debugOwnerCompanies = (_req: Request, res: Response) => {
  const items = Array.from(ownerCompanyMap.entries()).map(([email, code]) => ({ email, code }));
  res.json({ count: items.length, items });
};


export const ownerSignup = async (req: Request, res: Response) => {
    try {
      const { email, name, companyName, otp } = req.body;
  
      // Step 1: Verify OTP
      const isValid = verifyOtp(email, otp);
      if (!isValid) return res.status(401).json({ message: "Invalid or expired OTP" });
  
      // Step 2: Generate unique referral code
      const referralCode = crypto.randomBytes(3).toString("hex").toUpperCase();
  
      // Step 3: Create owner in DB
      const owner = new Owner({ name, email, companyName, referralCode });
      await owner.save();
  
      // Step 4: Create JWT
      const token = jwt.sign({ ownerId: owner._id }, JWT_SECRET, { expiresIn: "1h" });
  
      res.status(201).json({ message: "Owner signup successful", token, referralCode });
    } catch (err) {
      console.error("Signup error:", err);
      res.status(500).json({ message: "Server error" });
    }
  };
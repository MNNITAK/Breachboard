import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import Company from "../models/Company.js";
import Otp from "../models/Otp.js";
import { config } from "../config.js";
import { EmailNotConfiguredError, sendEmail } from "../utils/sendEmail.js";
import {
  MAX_OTP_ATTEMPTS,
  OTP_TTL_MS,
  generateCompanyCode,
  generateOtp,
  hashOtp,
  otpMatches,
} from "../utils/otp.js";
import { parseEmail, parseOtp, parseText } from "../utils/validation.js";

const TOKEN_LIFETIME = "2h";

const signToken = (email: string, role: "owner" | "employee", companyCode: string): string =>
  jwt.sign({ email, role, companyCode }, config.jwtSecret, {
    algorithm: "HS256",
    expiresIn: TOKEN_LIFETIME,
  });

/* POST /auth/request-otp */
export const requestOtp = async (req: Request, res: Response) => {
  const email = parseEmail(req.body?.email);
  if (!email) return res.status(400).json({ message: "A valid email is required" });

  try {
    const otp = generateOtp();

    // Store first, so a code is never emailed without a matching record.
    await Otp.findOneAndUpdate(
      { email },
      { otp: hashOtp(otp), expiresAt: Date.now() + OTP_TTL_MS, attempts: 0 },
      { upsert: true, setDefaultsOnInsert: true }
    );

    try {
      await sendEmail({
        to: email,
        subject: "Your InsightX verification code",
        text: `Your verification code is ${otp}. It expires in 5 minutes.`,
      });
    } catch (error) {
      await Otp.deleteOne({ email });
      if (error instanceof EmailNotConfiguredError) {
        console.error("Cannot send OTP: email credentials are not configured");
        return res.status(503).json({ message: "Email delivery is not configured" });
      }
      console.error("Failed to send OTP email:", error instanceof Error ? error.message : error);
      return res.status(502).json({ message: "Could not send the verification email" });
    }

    return res.status(200).json({ message: "OTP sent successfully" });
  } catch (error) {
    console.error("Error requesting OTP:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

type OtpCheck = { ok: true } | { ok: false; status: number; message: string };

/**
 * Checks a submitted code. Every call counts as an attempt (the counter is
 * incremented atomically before comparing), and the record is discarded once
 * it is expired or the attempts are used up. A matching record is left in
 * place; the caller deletes it when the signup it guards has succeeded.
 */
const checkOtp = async (email: string, otp: string): Promise<OtpCheck> => {
  const record = await Otp.findOneAndUpdate({ email }, { $inc: { attempts: 1 } }, { new: true });
  if (!record) return { ok: false, status: 401, message: "OTP not found or expired" };

  if (record.expiresAt < Date.now()) {
    await Otp.deleteOne({ email });
    return { ok: false, status: 401, message: "OTP not found or expired" };
  }
  if (record.attempts > MAX_OTP_ATTEMPTS) {
    await Otp.deleteOne({ email });
    return { ok: false, status: 429, message: "Too many attempts. Request a new OTP." };
  }
  if (!otpMatches(otp, record.otp)) {
    return { ok: false, status: 401, message: "Invalid OTP" };
  }
  return { ok: true };
};

const createUniqueCompanyCode = async (): Promise<string> => {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCompanyCode();
    if (!(await Company.exists({ companyCode: code }))) return code;
  }
  throw new Error("Could not generate a unique company code");
};

/* POST /auth/verify-otp: verifies the code and registers an owner or an employee. */
export const verifyOtpCode = async (req: Request, res: Response) => {
  const body = req.body ?? {};
  const email = parseEmail(body.email);
  const otp = parseOtp(body.otp);
  const name = parseText(body.name);
  const role = body.role;

  if (!email) return res.status(400).json({ message: "A valid email is required" });
  if (!otp) return res.status(400).json({ message: "OTP must be 6 digits" });
  if (role !== "owner" && role !== "employee")
    return res.status(400).json({ message: "Role must be owner or employee" });
  if (!name) return res.status(400).json({ message: "Name is required" });

  const companyName = role === "owner" ? parseText(body.companyName) : null;
  const referralCode =
    role === "employee" ? parseText(body.referralCode, 20)?.toUpperCase() ?? null : null;
  if (role === "owner" && !companyName)
    return res.status(400).json({ message: "Company name is required" });
  if (role === "employee" && !referralCode)
    return res.status(400).json({ message: "Referral code is required" });

  try {
    const check = await checkOtp(email, otp);
    if (!check.ok) return res.status(check.status).json({ message: check.message });

    if (await User.exists({ email })) {
      await Otp.deleteOne({ email });
      return res.status(409).json({ message: "This email is already registered" });
    }

    let companyCode: string;

    if (role === "owner") {
      companyCode = await createUniqueCompanyCode();
      // companyName is non-null here (checked above for owners); "?? undefined" satisfies mongoose 9 types.
      const company = await Company.create({ name: companyName ?? undefined, companyCode, ownerEmail: email });
      try {
        await User.create({ name, email, role: "owner", companyName: companyName ?? undefined, companyCode });
      } catch (error) {
        // Do not leave a company without its owner.
        await Company.deleteOne({ _id: company._id });
        throw error;
      }
    } else {
      const company = await Company.findOne({ companyCode: referralCode });
      // The code stays valid here so the user can retry with a corrected referral code.
      if (!company) return res.status(404).json({ message: "Invalid referral code" });

      companyCode = company.companyCode;
      await User.create({
        name,
        email,
        role: "employee",
        companyName: company.name,
        companyCode,
        referredBy: company.ownerEmail,
      });
    }

    await Otp.deleteOne({ email });

    return res.status(200).json({
      message: "OTP verified successfully",
      token: signToken(email, role, companyCode),
      companyCode,
    });
  } catch (error) {
    console.error("Verify OTP error:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

/* POST /auth/owner-signup: same as /auth/verify-otp with the role fixed to owner. */
export const ownerSignup = async (req: Request, res: Response) => {
  req.body = { ...(req.body ?? {}), role: "owner" };
  return verifyOtpCode(req, res);
};

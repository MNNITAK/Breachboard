import { Request, Response } from "express";
import { ownerCompanyMap } from "../controllers/authController"; 

export const verifyReferralCode = (req: Request, res: Response) => {
  const { referralCode } = req.body;
  if (!referralCode) return res.status(400).json({ message: "Referral code required" });

  // Search if this referral code exists for any owner
  const ownerEmail = Array.from(ownerCompanyMap.entries())
    .find(([_, code]) => code === referralCode)?.[0];

  if (!ownerEmail) {
    return res.status(404).json({ message: "Invalid referral code" });
  }

  return res.status(200).json({
    message: "Referral code valid",
    ownerEmail,
  });
};
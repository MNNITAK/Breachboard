import express from "express";
import { verifyReferralCode } from "../controllers/referralController.js";
import { rateLimit } from "../middlewares/rateLimit.js";

const router = express.Router();

// Referral codes are short, so lookups are limited to slow down guessing.
router.post(
  "/verify-referral",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 20 }),
  verifyReferralCode
);

export default router;

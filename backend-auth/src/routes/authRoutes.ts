import express from "express";
import { requestOtp, verifyOtpCode, ownerSignup } from "../controllers/authController.js";
import { verifyToken, AuthRequest } from "../middlewares/authMiddleware.js";
import { rateLimit } from "../middlewares/rateLimit.js";
import { parseEmail } from "../utils/validation.js";

const router = express.Router();

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const emailKey = (req: express.Request) => parseEmail(req.body?.email);

// Requesting a code sends an email, so it is limited per client and per address.
const requestOtpLimits = [
  rateLimit({ windowMs: FIFTEEN_MINUTES, max: 10 }),
  rateLimit({ windowMs: FIFTEEN_MINUTES, max: 3, key: emailKey }),
];
// Verification is limited per client here and per code in the controller.
const verifyOtpLimit = rateLimit({ windowMs: FIFTEEN_MINUTES, max: 20 });

router.post("/request-otp", requestOtpLimits, requestOtp);
router.post("/verify-otp", verifyOtpLimit, verifyOtpCode);
router.post("/owner-signup", verifyOtpLimit, ownerSignup);

router.get("/me", verifyToken, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

export default router;

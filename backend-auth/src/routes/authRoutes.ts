import express from "express";
import { requestOtp, verifyOtpCode } from "../controllers/authController";

const router = express.Router();

router.post("/request-otp", requestOtp);
router.post("/verify-otp", verifyOtpCode);

export default router;
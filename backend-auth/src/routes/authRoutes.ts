import express from "express";
import { requestOtp, verifyOtpCode, ownerSignup } from "../controllers/authController";
import { employeeSignup } from "../controllers/employeeController";
import { _debugOwnerCompanies } from "../controllers/authController";     // for testing

const router = express.Router();

router.post("/request-otp", requestOtp);
router.post("/verify-otp", verifyOtpCode);
router.get("/_debugOwnerCompanies", _debugOwnerCompanies);
router.post("/owner-signup", ownerSignup); 
router.post("/employee-signup", employeeSignup);


router.post("/owner-signup", ownerSignup);

export default router;
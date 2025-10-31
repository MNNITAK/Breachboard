import { Request, Response} from "express";
import { generateOtp, saveOtp, verifyOtp } from "../utils/otpStore";
import jwt from "jsonwebtoken";

const JWT_SECRET = "super_secret_key"; 

// Step 1: Request OTP
export const requestOtp = (req: Request, res: Response) => {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Email required" });
  
    const otp = generateOtp();
    saveOtp(email, otp);
  
    console.log(`📩 OTP for ${email}: ${otp}`); // mock send
    res.status(200).json({ message: "OTP sent successfully" });
  };

// Step 2: Verify OTP
export const verifyOtpCode = (req: Request, res: Response) => {
    const { email, otp } = req.body;
    if (!email || !otp) return res.status(400).json({ message: "Email and OTP required" });
  
    const isValid = verifyOtp(email, otp);
    if (!isValid) return res.status(401).json({ message: "Invalid or expired OTP" });
  
    const token = jwt.sign({ email }, JWT_SECRET, { expiresIn: "1h" });
    res.status(200).json({ message: "OTP verified", token });
};
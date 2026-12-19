import mongoose, { Schema, Document } from "mongoose";

export interface IOtp extends Document {
  email: string;
  otp: string; // SHA-256 hash of the code, never the code itself
  expiresAt: number;
  attempts: number; // verification attempts made against this code
}

const otpSchema = new Schema<IOtp>({
  email: { type: String, required: true, unique: true },
  otp: { type: String, required: true },
  expiresAt: { type: Number, required: true },
  attempts: { type: Number, required: true, default: 0 },
});

const Otp = mongoose.model<IOtp>("Otp", otpSchema);
export default Otp;

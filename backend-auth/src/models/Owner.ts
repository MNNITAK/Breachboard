import mongoose from "mongoose";

const ownerSchema = new mongoose.Schema({
  name: String,
  email: { type: String, required: true, unique: true },
  companyName: { type: String, required: true },
  referralCode: { type: String, required: true, unique: true },
});

export default mongoose.model("Owner", ownerSchema);
import mongoose from "mongoose";

const employeeSchema = new mongoose.Schema({
  name: String,
  email: { type: String, required: true, unique: true },
  company: { type: mongoose.Schema.Types.ObjectId, ref: "Owner" },
});

export default mongoose.model("Employee", employeeSchema);
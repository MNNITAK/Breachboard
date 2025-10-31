import express from "express";
import cors from "cors";
import authRoutes from "./routes/authRoutes";
import referralRoutes from "./routes/referralRoutes";

const app = express();
app.use(cors());
app.use(express.json());

app.use("/auth", authRoutes);
app.use("/auth", referralRoutes);

app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "auth-referral" });
});

const PORT = 4000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
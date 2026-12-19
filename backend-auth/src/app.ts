import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import mongoose from "mongoose";
import { config } from "./config.js";
import authRoutes from "./routes/authRoutes.js";
import referralRoutes from "./routes/referralRoutes.js";

export const app = express();

app.disable("x-powered-by");
app.use(
  cors({
    // Requests without an Origin header (curl, server-to-server) are not subject to CORS.
    origin: (origin, callback) => callback(null, !origin || config.corsOrigins.includes(origin)),
  })
);
app.use(express.json({ limit: "10kb" }));

app.use("/auth", authRoutes);
app.use("/auth", referralRoutes);

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "auth-referral" });
});

// Ready only when the database connection is up.
app.get("/ready", (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({ status: connected ? "ready" : "not-ready" });
});

app.use((_req, res) => {
  res.status(404).json({ message: "Not found" });
});

// Malformed or oversized JSON bodies and anything a handler did not catch.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = (err as { status?: number }).status;
  if (status && status >= 400 && status < 500) {
    return res.status(status).json({ message: "Invalid request body" });
  }
  console.error("Unhandled error:", err);
  return res.status(500).json({ message: "Internal Server Error" });
});

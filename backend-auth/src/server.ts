import mongoose from "mongoose";
import { config } from "./config.js";
import { app } from "./app.js";

async function main() {
  await mongoose.connect(config.mongoUrl, { serverSelectionTimeoutMS: 10_000 });
  console.log("MongoDB connected");

  const server = app.listen(config.port, () =>
    console.log(`Auth service listening on http://localhost:${config.port}`)
  );

  const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => {
      mongoose.disconnect().finally(() => process.exit(0));
    });
    // Do not hang forever on open connections.
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((error) => {
  console.error("Failed to start auth service:", error instanceof Error ? error.message : error);
  process.exit(1);
});

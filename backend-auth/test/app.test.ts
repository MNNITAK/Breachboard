// HTTP-level tests for everything that is decided before the database is
// touched: validation, auth, CORS and rate limiting. No MongoDB is needed.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import jwt from "jsonwebtoken";

const SECRET = "test-secret-test-secret-test-secret-1234";
process.env.JWT_SECRET = SECRET;
process.env.MONGODB_URL = "mongodb://127.0.0.1:1/unused";
process.env.CORS_ORIGINS = "http://localhost:3001";

let server: Server;
let base: string;

const listen = (app: express.Express): Promise<Server> =>
  new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

before(async () => {
  const { app } = await import("../src/app.js");
  server = await listen(app);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.close();
});

test("health responds without a database", async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
});

test("ready reports 503 while the database is not connected", async () => {
  const res = await fetch(`${base}/ready`);
  assert.equal(res.status, 503);
});

test("request-otp rejects a missing or malformed email with 400", async () => {
  assert.equal((await post("/auth/request-otp", {})).status, 400);
  assert.equal((await post("/auth/request-otp", { email: "nope" })).status, 400);
  assert.equal((await post("/auth/request-otp", { email: { $ne: null } })).status, 400);
});

test("verify-otp validates every field before touching the database", async () => {
  const valid = { email: "a@example.com", otp: "123456", role: "owner", name: "A", companyName: "C" };
  assert.equal((await post("/auth/verify-otp", { ...valid, email: "x" })).status, 400);
  assert.equal((await post("/auth/verify-otp", { ...valid, otp: "12" })).status, 400);
  assert.equal((await post("/auth/verify-otp", { ...valid, role: "admin" })).status, 400);
  assert.equal((await post("/auth/verify-otp", { ...valid, name: "" })).status, 400);
  assert.equal((await post("/auth/verify-otp", { ...valid, companyName: "" })).status, 400);
  assert.equal(
    (await post("/auth/verify-otp", { ...valid, role: "employee", referralCode: "" })).status,
    400
  );
});

test("verify-referral rejects a non-string code with 400", async () => {
  assert.equal((await post("/auth/verify-referral", { referralCode: { $ne: "" } })).status, 400);
});

test("malformed JSON gets 400, not 500", async () => {
  assert.equal((await post("/auth/request-otp", "{not json")).status, 400);
});

test("the removed employee-signup route is gone", async () => {
  assert.equal((await post("/auth/employee-signup", {})).status, 404);
});

test("/auth/me requires a token signed with the configured secret", async () => {
  assert.equal((await fetch(`${base}/auth/me`)).status, 401);

  const forged = jwt.sign({ email: "a@example.com" }, "super_secret_key_dev");
  const bad = await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${forged}` } });
  assert.equal(bad.status, 401);

  const token = jwt.sign({ email: "a@example.com", role: "owner" }, SECRET, { expiresIn: "1h" });
  const ok = await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).user.email, "a@example.com");
});

test("/auth/me rejects an expired token and an unsigned (alg none) token", async () => {
  const expired = jwt.sign({ email: "a@example.com" }, SECRET, { expiresIn: -10 });
  const res1 = await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${expired}` } });
  assert.equal(res1.status, 401);

  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "none", typ: "JWT" })}.${encode({ email: "a@example.com" })}.`;
  const res2 = await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${unsigned}` } });
  assert.equal(res2.status, 401);
});

test("CORS allows only configured origins", async () => {
  const allowed = await fetch(`${base}/health`, { headers: { Origin: "http://localhost:3001" } });
  assert.equal(allowed.headers.get("access-control-allow-origin"), "http://localhost:3001");

  const denied = await fetch(`${base}/health`, { headers: { Origin: "http://evil.example" } });
  assert.equal(denied.headers.get("access-control-allow-origin"), null);
});

test("rateLimit returns 429 with Retry-After once the limit is passed, per key", async () => {
  const { rateLimit } = await import("../src/middlewares/rateLimit.js");
  const app = express();
  app.use(express.json());
  app.post(
    "/limited",
    rateLimit({ windowMs: 60_000, max: 2, key: (req) => req.body?.who ?? null }),
    (_req, res) => res.json({ ok: true })
  );
  const s = await listen(app);
  const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}/limited`;
  const hit = (who?: string) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(who ? { who } : {}),
    });
  try {
    assert.equal((await hit("a")).status, 200);
    assert.equal((await hit("a")).status, 200);
    const blocked = await hit("a");
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
    assert.equal((await hit("b")).status, 200, "another key has its own budget");
    assert.equal((await hit()).status, 200, "a null key is not limited");
  } finally {
    s.close();
  }
});

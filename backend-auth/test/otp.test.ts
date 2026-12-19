import test from "node:test";
import assert from "node:assert/strict";
import { generateCompanyCode, generateOtp, hashOtp, otpMatches } from "../src/utils/otp.js";
import { parseEmail, parseOtp, parseText } from "../src/utils/validation.js";

test("generateOtp returns six digits, including leading zeros", () => {
  for (let i = 0; i < 2000; i++) {
    assert.match(generateOtp(), /^\d{6}$/);
  }
});

test("generateOtp does not repeat one value", () => {
  const codes = new Set(Array.from({ length: 200 }, generateOtp));
  assert.ok(codes.size > 150);
});

test("otpMatches accepts the right code and rejects others", () => {
  const stored = hashOtp("042917");
  assert.equal(otpMatches("042917", stored), true);
  assert.equal(otpMatches("042918", stored), false);
  assert.equal(otpMatches("", stored), false);
});

test("otpMatches rejects a malformed stored hash instead of throwing", () => {
  assert.equal(otpMatches("123456", "not-a-hash"), false);
  assert.equal(otpMatches("123456", ""), false);
});

test("the stored hash is not the code itself", () => {
  assert.notEqual(hashOtp("123456"), "123456");
  assert.match(hashOtp("123456"), /^[0-9a-f]{64}$/);
});

test("generateCompanyCode returns six uppercase hex characters", () => {
  assert.match(generateCompanyCode(), /^[0-9A-F]{6}$/);
});

test("parseEmail normalises valid addresses and rejects everything else", () => {
  assert.equal(parseEmail("  Ada@Example.COM "), "ada@example.com");
  assert.equal(parseEmail("no-at-sign"), null);
  assert.equal(parseEmail("a@b"), null);
  assert.equal(parseEmail({ $ne: null }), null);
  assert.equal(parseEmail(undefined), null);
  assert.equal(parseEmail(`${"a".repeat(250)}@example.com`), null);
});

test("parseOtp and parseText reject non-strings and bad shapes", () => {
  assert.equal(parseOtp("123456"), "123456");
  assert.equal(parseOtp("12345"), null);
  assert.equal(parseOtp("12345a"), null);
  assert.equal(parseOtp(123456), null);
  assert.equal(parseText("  Ada  "), "Ada");
  assert.equal(parseText("   "), null);
  assert.equal(parseText("x".repeat(201)), null);
  assert.equal(parseText({ $gt: "" }), null);
});

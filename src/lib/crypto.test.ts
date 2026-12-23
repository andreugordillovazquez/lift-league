import { expect, test, vi } from "vitest";

import { decrypt, encrypt } from "./crypto";

test("decrypts what it encrypted", () => {
  const encrypted = encrypt("secret token", "user-1");
  expect(encrypted).not.toContain("secret token");
  expect(decrypt(encrypted, "user-1")).toBe("secret token");
});

test("encrypts the same value differently each time", () => {
  expect(encrypt("a", "user-1")).not.toBe(encrypt("a", "user-1"));
});

test("rejects a value that belongs to another context", () => {
  expect(() => decrypt(encrypt("a", "user-1"), "user-2")).toThrow();
});

test("rejects a value that was changed", () => {
  const bytes = Buffer.from(encrypt("secret", "user-1"), "base64");
  bytes[bytes.length - 1] ^= 1;
  expect(() => decrypt(bytes.toString("base64"), "user-1")).toThrow();
});

test("rejects a key with the wrong length", () => {
  vi.stubEnv("TOKEN_ENCRYPTION_KEY", "c2hvcnQ=");
  expect(() => encrypt("a", "user-1")).toThrow("32 bytes");
  vi.unstubAllEnvs();
});

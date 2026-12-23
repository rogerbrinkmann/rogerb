import assert from "node:assert/strict";
import test from "node:test";
import { getFirebaseAuthErrorMessage } from "./authMessages.js";

test("explains common Google sign-in errors", () => {
  assert.match(
    getFirebaseAuthErrorMessage({ code: "auth/unauthorized-domain" }),
    /authorized domains/,
  );
  assert.match(
    getFirebaseAuthErrorMessage({ code: "auth/popup-blocked" }),
    /blocked/,
  );
});

test("provides a fallback for unknown authentication errors", () => {
  assert.equal(
    getFirebaseAuthErrorMessage(null),
    "Google sign-in failed. Please try again.",
  );
});

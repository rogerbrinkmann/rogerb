import assert from "node:assert/strict";
import test from "node:test";
import {
  LINK_TITLE_LIMIT,
  LINK_URL_LIMIT,
  validateLinkInput,
} from "./links.js";

test("trims and validates a website link", () => {
  assert.deepEqual(validateLinkInput("  My site  ", " https://example.com "), {
    valid: true,
    value: { title: "My site", url: "https://example.com" },
  });
});

test("requires a name and a valid HTTP or HTTPS URL", () => {
  assert.equal(validateLinkInput("", "https://example.com").valid, false);
  assert.equal(validateLinkInput("My site", "").valid, false);
  assert.equal(
    validateLinkInput("Unsafe", "javascript:alert(1)").valid,
    false,
  );
});

test("enforces title and URL length limits", () => {
  assert.equal(
    validateLinkInput("x".repeat(LINK_TITLE_LIMIT + 1), "https://example.com")
      .valid,
    false,
  );
  assert.equal(
    validateLinkInput("My site", `https://example.com/${"x".repeat(LINK_URL_LIMIT)}`)
      .valid,
    false,
  );
});

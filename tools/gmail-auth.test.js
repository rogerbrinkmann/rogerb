import assert from "node:assert/strict";
import test from "node:test";
import { savedGmailAuth } from "./gmail-auth.js";

test("saved Gmail credentials refresh access tokens without deprecated fromJSON", async () => {
  const auth = savedGmailAuth({
    type: "authorized_user",
    client_id: "test-client",
    client_secret: "test-secret",
    refresh_token: "test-refresh-token",
  });
  auth.transporter.request = async ({ data }) => {
    assert.equal(data.get("grant_type"), "refresh_token");
    assert.equal(data.get("client_id"), "test-client");
    assert.equal(data.get("client_secret"), "test-secret");
    assert.equal(data.get("refresh_token"), "test-refresh-token");
    return { data: { access_token: "test-access-token", expires_in: 3600 } };
  };
  assert.equal((await auth.getAccessToken()).token, "test-access-token");
  assert.equal(auth.credentials.refresh_token, "test-refresh-token");
});

test("invalid saved Gmail credentials are rejected", () => {
  assert.throws(() => savedGmailAuth({ type: "authorized_user" }), /Invalid Gmail token secret/);
});

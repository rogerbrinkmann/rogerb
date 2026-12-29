import assert from "node:assert/strict";
import test from "node:test";
import { extractGeminiEvents } from "./gemini-events.js";

test("requests structured event extraction using the current date", async () => {
  let request;
  const ai = { models: { generateContent: async (options) => {
    request = options;
    return { candidates: [{ finishReason: "STOP" }], text: '{"events":[]}' };
  } } };
  const events = await extractGeminiEvents(ai, "test-model", "newsletter", new Date("2026-12-29T12:00:00Z"));
  assert.deepEqual(events, []);
  assert.equal(request.contents, "newsletter");
  assert.equal(request.model, "test-model");
  assert.match(request.config.systemInstruction, /2026-12-29/);
  assert.equal(request.config.responseMimeType, "application/json");
  assert.ok(request.config.responseSchema.properties.events);
});

test("rejects incomplete or invalid model responses", async () => {
  const ai = { models: { generateContent: async () => ({
    candidates: [{ finishReason: "MAX_TOKENS" }], text: '{"events":[]}',
  }) } };
  await assert.rejects(extractGeminiEvents(ai, "model", "newsletter"), /finish reason: MAX_TOKENS/);
  ai.models.generateContent = async () => ({ candidates: [{ finishReason: "STOP" }], text: "invalid" });
  await assert.rejects(extractGeminiEvents(ai, "model", "newsletter"), /invalid JSON/);
});

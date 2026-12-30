import assert from "node:assert/strict";
import test from "node:test";
import { extractGeminiEvents } from "./gemini-events.js";

function response(data, urlMetadata) {
  const candidate = { finishReason: "STOP" };
  if (urlMetadata) candidate.urlContextMetadata = { urlMetadata };
  return { candidates: [candidate], text: JSON.stringify(data) };
}

function eventWithUrl(eventInfoUrl, title = "Winter retreat", startDate = null, endDate = null) {
  return {
    title,
    startDate,
    endDate,
    location: "Gaflenz",
    description: "A retreat.",
    registrationUrl: null,
    eventInfoUrl,
  };
}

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
  assert.ok(request.config.responseSchema.properties.events.items.properties.eventInfoUrl);
});

test("uses an event page to fill missing dates without replacing newsletter dates", async () => {
  const pageUrl = "https://events.example.com/winter-retreat";
  const requests = [];
  const ai = { models: { generateContent: async (options) => {
    requests.push(options);
    if (requests.length === 1) {
      return response({ events: [eventWithUrl(pageUrl, "Winter retreat", "2027-01-29")] });
    }
    return response(
      { updates: [{ index: 0, startDate: "2027-02-01", endDate: "2027-02-02" }] },
      [{ retrievedUrl: pageUrl, urlRetrievalStatus: "URL_RETRIEVAL_STATUS_SUCCESS" }],
    );
  } } };

  const events = await extractGeminiEvents(
    ai,
    "model",
    `Newsletter [Link: ${pageUrl}]`,
    new Date("2026-12-29T12:00:00Z"),
  );

  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1].config.tools, [{ urlContext: {} }]);
  assert.match(requests[1].contents, new RegExp(pageUrl));
  assert.equal(events[0].startDate, "2027-01-29");
  assert.equal(events[0].endDate, "2027-02-02");
  assert.equal("eventInfoUrl" in events[0], false);
});

test("does not apply dates from a page that URL Context could not retrieve", async () => {
  const pageUrl = "https://events.example.com/winter-retreat";
  let requestCount = 0;
  const ai = { models: { generateContent: async () => {
    requestCount += 1;
    if (requestCount === 1) return response({ events: [eventWithUrl(pageUrl)] });
    return response(
      { updates: [{ index: 0, startDate: "2027-01-29", endDate: "2027-02-02" }] },
      [{ retrievedUrl: pageUrl, urlRetrievalStatus: "URL_RETRIEVAL_STATUS_ERROR" }],
    );
  } } };

  const events = await extractGeminiEvents(ai, "model", `[Link: ${pageUrl}]`);

  assert.equal(requestCount, 2);
  assert.equal(events[0].startDate, null);
  assert.equal(events[0].endDate, null);
});

test("does not fetch unlinked or local event URLs", async () => {
  for (const [eventUrl, newsletter] of [
    ["https://events.example.com/not-linked", "[Link: https://news.example.com/general]"],
    ["http://127.0.0.1/private", "[Link: http://127.0.0.1/private]"],
    ["http://localhost./private", "[Link: http://localhost./private]"],
    ["https://events.example.com:8443/private", "[Link: https://events.example.com:8443/private]"],
    ["https://user:pass@events.example.com/private", "[Link: https://user:pass@events.example.com/private]"],
  ]) {
    let requestCount = 0;
    const ai = { models: { generateContent: async () => {
      requestCount += 1;
      return response({ events: [eventWithUrl(eventUrl)] });
    } } };

    await extractGeminiEvents(ai, "model", newsletter);
    assert.equal(requestCount, 1);
  }
});

test("limits URL Context to five distinct event pages per newsletter", async () => {
  const pageUrls = Array.from({ length: 6 }, (_, index) =>
    `https://events.example.com/event-${index + 1}`,
  );
  const requestedEvents = pageUrls.map((url, index) =>
    eventWithUrl(url, `Event ${index + 1}`),
  );
  const requests = [];
  const ai = { models: { generateContent: async (options) => {
    requests.push(options);
    if (requests.length === 1) return response({ events: requestedEvents });
    return response(
      {
        updates: pageUrls.slice(0, 5).map((_, index) => ({
          index,
          startDate: "2027-01-29",
          endDate: "2027-02-02",
        })),
      },
      pageUrls.slice(0, 5).map((retrievedUrl) => ({
        retrievedUrl,
        urlRetrievalStatus: "URL_RETRIEVAL_STATUS_SUCCESS",
      })),
    );
  } } };

  const body = pageUrls.map((url) => `[Link: ${url}]`).join(" ");
  const events = await extractGeminiEvents(ai, "model", body);

  assert.equal(requests.length, 2);
  assert.doesNotMatch(requests[1].contents, /event-6/);
  assert.equal(events[4].startDate, "2027-01-29");
  assert.equal(events[5].startDate, null);
});

test("rejects incomplete or invalid model responses", async () => {
  const ai = { models: { generateContent: async () => ({
    candidates: [{ finishReason: "MAX_TOKENS" }], text: '{"events":[]}',
  }) } };
  await assert.rejects(extractGeminiEvents(ai, "model", "newsletter"), /finish reason: MAX_TOKENS/);
  ai.models.generateContent = async () => ({ candidates: [{ finishReason: "STOP" }], text: "invalid" });
  await assert.rejects(extractGeminiEvents(ai, "model", "newsletter"), /invalid JSON/);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  collectEvents, CollectorError, describeError, messageText, SENDER, validateEvents,
} from "./event-collector.js";

test("logs own error messages but only identifiers from library errors", () => {
  assert.equal(describeError(new CollectorError("Known reason.")), "Known reason.");
  const error = Object.assign(new SyntaxError("private newsletter text"), { code: "bad value", status: 429 });
  assert.equal(describeError(error), "SyntaxError, status 429");
});

const encode = (text) => Buffer.from(text).toString("base64url");
const event = {
  title: "Winter retreat",
  startDate: "2027-01-29",
  endDate: "2027-02-02",
  location: "Gaflenz",
  description: "A retreat.",
  registrationUrl: "https://example.com/register",
};

function fixture() {
  const collections = new Map([
    ["gmailSubjects", new Map([["existing", { subject: "Already imported" }]])],
  ]);
  let fetchCount = 0;
  const firestore = {
    collection(name) {
      if (!collections.has(name)) collections.set(name, new Map());
      const documents = collections.get(name);
      return {
        where(field, operator, value) {
          return { collectionName: name, field, operator, value };
        },
        doc(id) {
          return {
            id,
            collectionName: name,
            get: async () => ({ exists: documents.has(id) }),
            create: async (data) => {
              if (documents.has(id)) throw Object.assign(new Error("exists"), { code: 6 });
              documents.set(id, data);
            },
          };
        },
      };
    },
  };
  firestore.runTransaction = async (operation) => operation({
    get: async (query) => {
      if (query.operator !== "==") throw new Error("Unsupported test query.");
      const documents = collections.get(query.collectionName);
      return {
        docs: [...documents.entries()]
          .filter(([, data]) => data[query.field] === query.value)
          .map(([id, data]) => ({
            id,
            ref: { id, collectionName: query.collectionName },
            data: () => data,
          })),
      };
    },
    create: (reference, data) => {
      const documents = collections.get(reference.collectionName);
      if (documents.has(reference.id)) throw Object.assign(new Error("exists"), { code: 6 });
      documents.set(reference.id, data);
    },
    update: (reference, data) => {
      const documents = collections.get(reference.collectionName);
      if (!documents.has(reference.id)) throw Object.assign(new Error("missing"), { code: 5 });
      documents.set(reference.id, { ...documents.get(reference.id), ...data });
    },
  });
  const gmail = {
    users: {
      getProfile: async () => ({ data: { emailAddress: "owner@example.com" } }),
      messages: {
        list: async () => ({ data: { messages: [{ id: "a" }, { id: "b" }] } }),
        get: async ({ id }) => {
          fetchCount += 1;
          return {
            data: {
              id,
              payload: {
                mimeType: "text/plain",
                headers: [{ name: "From", value: `Sender <${SENDER}>` }],
                body: { data: encode("A newsletter announcing a winter retreat.") },
              },
            },
          };
        },
      },
    },
  };
  return {
    gmail, firestore, collections,
    importedAt: () => "server-time",
    extract: async () => [event],
    getFetchCount: () => fetchCount,
  };
}

test("backfills existing messages and deduplicates drafts and reruns", async () => {
  const setup = fixture();
  assert.deepEqual(await collectEvents(setup), {
    scanned: 2, processed: 2, drafts: 1, duplicates: 1, skipped: 0,
  });
  const draft = [...setup.collections.get("eventDrafts").values()][0];
  assert.equal(draft.status, "needs_review");
  assert.equal(draft.title, event.title);
  assert.equal(draft.createdAt, "server-time");
  assert.deepEqual(await collectEvents(setup), {
    scanned: 2, processed: 0, drafts: 0, duplicates: 0, skipped: 2,
  });
  assert.equal(setup.getFetchCount(), 2);
});

test("deduplicates undated events across newsletters by title and location", async () => {
  const setup = fixture();
  const undated = { ...event, startDate: null, endDate: null };
  const counts = await collectEvents({ ...setup, extract: async () => [undated] });
  assert.equal(counts.drafts, 1);
  assert.equal(counts.duplicates, 1);
});

test("deduplicates similar titles at the same dates and compatible locations", async () => {
  const setup = fixture();
  const variants = [
    { ...event, title: "Ski and Snowboard Retreat", location: "Gaflenz", registrationUrl: "https://example.com/ski" },
    { ...event, title: "Ski Retreat in Gaflenz", location: "Gaflenz, Austria", registrationUrl: "https://example.com/retreat" },
  ];
  let extraction = 0;
  const counts = await collectEvents({
    ...setup,
    extract: async () => [variants[extraction++]],
  });

  assert.equal(counts.drafts, 1);
  assert.equal(counts.duplicates, 1);
  assert.equal(setup.collections.get("eventDrafts").size, 1);
});

test("matches undated title variants by registration URL and fills missing dates", async () => {
  const setup = fixture();
  const registrationUrl = "https://forms.gle/empower";
  const variants = [
    { ...event, title: "EMPOWER", startDate: null, endDate: null, location: "Europe", registrationUrl },
    { ...event, title: "EMPOWER Program", location: "Europe", registrationUrl },
  ];
  let extraction = 0;
  const counts = await collectEvents({
    ...setup,
    extract: async () => [variants[extraction++]],
  });

  const draft = [...setup.collections.get("eventDrafts").values()][0];
  assert.equal(counts.drafts, 1);
  assert.equal(counts.duplicates, 1);
  assert.equal(draft.title, "EMPOWER");
  assert.equal(draft.startDate, event.startDate);
  assert.equal(draft.endDate, event.endDate);
});

test("keeps yearly events with conflicting dates separate", async () => {
  const setup = fixture();
  const registrationUrl = "https://example.com/annual-retreat";
  const variants = [
    { ...event, registrationUrl },
    { ...event, startDate: "2028-01-29", endDate: "2028-02-02", registrationUrl },
  ];
  let extraction = 0;
  const counts = await collectEvents({
    ...setup,
    extract: async () => [variants[extraction++]],
  });

  assert.equal(counts.drafts, 2);
  assert.equal(counts.duplicates, 0);
  assert.equal(setup.collections.get("eventDrafts").size, 2);
});

test("failed extraction leaves no checkpoint and retries safely", async () => {
  const setup = fixture();
  await assert.rejects(collectEvents({ ...setup, extract: async () => { throw new Error("model failed"); } }), /model failed/);
  assert.equal(setup.collections.get("gmailEventImports").size, 0);
  assert.equal((await collectEvents(setup)).processed, 2);
});

test("extracts inline and attached text and retains HTML links", async () => {
  const gmail = {
    users: {
      messages: {
        attachments: {
          get: async () => ({ data: { data: encode('<p>Register <a href="https://example.com">here</a></p>') } }),
        },
      },
    },
  };
  const body = await messageText(gmail, {
    id: "a",
    payload: {
      parts: [
        { mimeType: "text/plain", body: { data: encode("Newsletter") } },
        { mimeType: "text/html", body: { attachmentId: "html" } },
        { filename: "ignored.txt", mimeType: "text/plain", body: { data: encode("attachment") } },
      ],
    },
  });
  assert.match(body.text, /Newsletter/);
  assert.match(body.text, /https:\/\/example.com/);
  assert.doesNotMatch(body.text, /attachment/);
  assert.equal(body.hasImages, false);
});

test("flags newsletters containing images for review", async () => {
  const body = await messageText({}, {
    payload: {
      mimeType: "text/html",
      body: { data: encode("<p>Newsletter</p><img src='event.png'>") },
    },
  });
  assert.equal(body.hasImages, true);
});

test("rejects malformed or partial AI data and invalid links and dates", () => {
  assert.deepEqual(validateEvents([event]), [event]);
  assert.throws(() => validateEvents(null), /invalid event list/);
  assert.throws(() => validateEvents([{ ...event, startDate: "2027-02-30" }]), /invalid event fields/);
  assert.throws(() => validateEvents([{ ...event, endDate: "2027-01-01" }]), /invalid event fields/);
  assert.throws(() => validateEvents([{ ...event, registrationUrl: "javascript:alert(1)" }]), /invalid registration URL/);
  assert.throws(() => validateEvents([{ ...event, location: undefined }]), /invalid event fields/);
});

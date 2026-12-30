import { createHash } from "node:crypto";
import { Parser } from "htmlparser2";
export const SENDER = "ffwpu-europe@europeanoffice.ccsend.com";

const MAX_BODY_BYTES = 500_000;
const MAX_EVENTS = 100;
const DRAFTS = "eventDrafts";
const PROCESSED = "gmailEventImports";
const TITLE_STOP_WORDS = new Set([
  "a", "an", "and", "at", "for", "in", "of", "on", "the", "to", "program", "programme",
]);

// Messages are logged, so they must never contain email content or credentials.
export class CollectorError extends Error {}

export function describeError(error) {
  if (error instanceof CollectorError) return error.message;
  // Library messages can quote email or token content, so log identifiers only.
  const safe = (value) => /^[a-z0-9_-]+$/i.test(String(value ?? ""));
  return [
    safe(error?.name) ? error.name : "UnknownError",
    safe(error?.code) ? `code ${error.code}` : "",
    safe(error?.status) ? `status ${error.status}` : "",
  ].filter(Boolean).join(", ");
}

function hash(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function htmlText(html) {
  const result = [];
  let hidden = 0;
  const parser = new Parser({
    onopentag(name, attributes) {
      if (name === "script" || name === "style") hidden += 1;
      if (!hidden && name === "a" && attributes.href) {
        result.push(` [Link: ${attributes.href}] `);
      }
      if (!hidden && ["p", "br", "div", "li", "tr", "h1", "h2", "h3"].includes(name)) {
        result.push("\n");
      }
    },
    ontext(text) {
      if (!hidden) result.push(text);
    },
    onclosetag(name) {
      if (name === "script" || name === "style") hidden -= 1;
    },
  }, { decodeEntities: true });
  parser.end(html);
  return result.join("").replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*\n/g, "\n\n");
}

export async function messageText(gmail, message) {
  const bodies = [];
  let total = 0;
  let hasImages = false;
  async function visit(part) {
    if (part.mimeType?.startsWith("image/")) hasImages = true;
    if (part.filename) return;
    if (["text/plain", "text/html"].includes(part.mimeType)) {
      let data = part.body?.data;
      if (!data && part.body?.attachmentId) {
        const response = await gmail.users.messages.attachments.get({
          userId: "me", messageId: message.id, id: part.body.attachmentId,
        });
        data = response.data.data;
        if (!data) throw new CollectorError("Gmail returned an empty text attachment.");
      }
      if (data) {
        const bytes = Buffer.from(data, "base64url");
        total += bytes.length;
        if (total > MAX_BODY_BYTES) throw new CollectorError("Newsletter exceeds the body size limit.");
        const contentType = part.headers?.find((h) => h.name?.toLowerCase() === "content-type")?.value;
        const charset = contentType?.match(/charset\s*=\s*"?([^";\s]+)/i)?.[1] ?? "utf-8";
        const text = new TextDecoder(charset, { fatal: true }).decode(bytes);
        if (part.mimeType === "text/html" && /<img\b/i.test(text)) hasImages = true;
        bodies.push(part.mimeType === "text/html" ? htmlText(text) : text);
      }
    }
    for (const child of part.parts ?? []) await visit(child);
  }
  await visit(message.payload ?? {});
  if (!bodies.length) throw new CollectorError("Newsletter has no readable text body.");
  return {
    text: bodies.join("\n\n--- Alternative email representation ---\n\n"),
    hasImages,
  };
}

export function isValidEventDate(value) {
  if (value === null) return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function validateEvents(events) {
  if (!Array.isArray(events) || events.length > MAX_EVENTS) {
    throw new CollectorError("Gemini returned an invalid event list.");
  }
  return events.map((event) => {
    if (!event || typeof event !== "object" || Array.isArray(event)) {
      throw new CollectorError("Gemini returned an invalid event.");
    }
    const { title, startDate, endDate, location, description, registrationUrl } = event;
    if (typeof title !== "string" || !title.trim() || title.length > 200 ||
        !isValidEventDate(startDate) || !isValidEventDate(endDate) ||
        (startDate && endDate && startDate > endDate) ||
        ![location, description, registrationUrl].every((v) => v === null || typeof v === "string") ||
        (location?.length ?? 0) > 500 || (description?.length ?? 0) > 4000 ||
        (registrationUrl?.length ?? 0) > 2048) {
      throw new CollectorError("Gemini returned invalid event fields.");
    }
    if (registrationUrl !== null) {
      let parsed;
      try { parsed = new URL(registrationUrl); } catch { throw new CollectorError("Gemini returned an invalid registration URL."); }
      if (!["http:", "https:"].includes(parsed.protocol)) {
        throw new CollectorError("Gemini returned an invalid registration URL.");
      }
    }
    return { title: title.trim(), startDate, endDate, location, description, registrationUrl };
  });
}

function words(value) {
  if (typeof value !== "string") return [];
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function eventTitleSimilarity(left, right) {
  const leftLocation = new Set(words(left.location));
  const rightLocation = new Set(words(right.location));
  const leftTitle = new Set(words(left.title).filter(
    (word) => !TITLE_STOP_WORDS.has(word) && !leftLocation.has(word),
  ));
  const rightTitle = new Set(words(right.title).filter(
    (word) => !TITLE_STOP_WORDS.has(word) && !rightLocation.has(word),
  ));
  if (leftTitle.size === 0 || rightTitle.size === 0) return 0;

  let shared = 0;
  for (const word of leftTitle) {
    if (rightTitle.has(word)) shared += 1;
  }
  return (2 * shared) / (leftTitle.size + rightTitle.size);
}

function locationParts(value) {
  if (typeof value !== "string" || !value.trim()) return [];
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .split(/[;,]/)
    .map((part) => words(part).join(" "))
    .filter(Boolean);
}

function locationsCompatible(left, right) {
  const leftParts = locationParts(left);
  const rightParts = locationParts(right);
  if (leftParts.length === 0 || rightParts.length === 0) return false;
  const isPrefix = (shorter, longer) =>
    shorter.length <= longer.length && shorter.every((part, index) => part === longer[index]);
  return isPrefix(leftParts, rightParts) || isPrefix(rightParts, leftParts);
}

function normalizedRegistrationUrl(value) {
  if (typeof value !== "string") return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
  url.hash = "";
  return url.href;
}

function datesConflict(left, right) {
  return ["startDate", "endDate"].some(
    (field) => left[field] && right[field] && left[field] !== right[field],
  );
}

function hasMatchingDate(left, right) {
  return ["startDate", "endDate"].some(
    (field) => left[field] && left[field] === right[field],
  );
}

function isConservativeDuplicate(left, right) {
  if (datesConflict(left, right) ||
      eventTitleSimilarity(left, right) < 0.75 ||
      !locationsCompatible(left.location, right.location)) {
    return false;
  }

  const leftUrl = normalizedRegistrationUrl(left.registrationUrl);
  const rightUrl = normalizedRegistrationUrl(right.registrationUrl);
  return Boolean(leftUrl && leftUrl === rightUrl) || hasMatchingDate(left, right);
}

function eventDraftQueries(collection, event) {
  const queries = [];
  for (const field of ["startDate", "endDate"]) {
    if (event[field]) queries.push(collection.where(field, "==", event[field]));
  }

  const registrationUrls = new Set([
    event.registrationUrl,
    normalizedRegistrationUrl(event.registrationUrl),
  ]);
  for (const url of registrationUrls) {
    if (typeof url === "string" && Buffer.byteLength(url, "utf8") <= 1500) {
      queries.push(collection.where("registrationUrl", "==", url));
    }
  }
  return queries;
}

async function createDraftIfUnique(firestore, reference, event, data) {
  return firestore.runTransaction(async (transaction) => {
    const candidates = new Map();
    const collection = firestore.collection(DRAFTS);
    for (const query of eventDraftQueries(collection, event)) {
      const snapshot = await transaction.get(query);
      for (const document of snapshot.docs) candidates.set(document.id, document);
    }

    for (const document of candidates.values()) {
      const existing = document.data();
      if (!isConservativeDuplicate(existing, event)) continue;

      const dateUpdates = {};
      if (existing.startDate == null && event.startDate !== null) {
        dateUpdates.startDate = event.startDate;
      }
      if (existing.endDate == null && event.endDate !== null) {
        dateUpdates.endDate = event.endDate;
      }
      if (Object.keys(dateUpdates).length > 0) {
        transaction.update(document.ref, dateUpdates);
      }
      return false;
    }

    transaction.create(reference, data);
    return true;
  });
}

export async function collectEvents({ gmail, firestore, extract, importedAt }) {
  const profile = (await gmail.users.getProfile({ userId: "me" })).data;
  if (typeof profile.emailAddress !== "string" || !profile.emailAddress) {
    throw new CollectorError("Gmail did not return the signed-in mailbox address.");
  }
  const mailbox = profile.emailAddress.toLowerCase();
  const counts = { scanned: 0, processed: 0, drafts: 0, duplicates: 0, skipped: 0 };
  const pages = new Set();
  let pageToken;
  do {
    const page = (await gmail.users.messages.list({
      userId: "me", q: `from:${SENDER}`, includeSpamTrash: true, maxResults: 500, pageToken,
    })).data;
    for (const item of page.messages ?? []) {
      if (!item.id) throw new CollectorError("Gmail returned a message without an ID.");
      counts.scanned += 1;
      const sourceId = hash([mailbox, item.id]);
      const checkpoint = firestore.collection(PROCESSED).doc(sourceId);
      if ((await checkpoint.get()).exists) {
        counts.skipped += 1;
        continue;
      }
      const message = (await gmail.users.messages.get({
        userId: "me", id: item.id, format: "full",
      })).data;
      const from = message.payload?.headers?.find((h) => h.name?.toLowerCase() === "from")?.value;
      if (typeof from !== "string") throw new CollectorError("A newsletter has no From header.");
      const address = from.trim().match(/(?:^|<)\s*([^<>\s]+@[^<>\s]+)\s*>?$/)?.[1];
      if (address?.toLowerCase() !== SENDER) {
        counts.skipped += 1;
        continue;
      }
      const body = await messageText(gmail, message);
      const events = validateEvents(await extract(body.text));
      for (const event of events) {
        const normalizedTitle = event.title.toLowerCase().replace(/\s+/g, " ");
        const location = (event.location ?? "").toLowerCase().trim();
        const key = event.startDate
          ? [normalizedTitle, event.startDate, location]
          : [normalizedTitle, location];
        const collection = firestore.collection(DRAFTS);
        const reference = collection.doc(hash(key));
        try {
          const created = await createDraftIfUnique(firestore, reference, event, {
            ...event, sourceId, status: "needs_review", createdAt: importedAt(),
          });
          if (created) {
            counts.drafts += 1;
          } else {
            counts.duplicates += 1;
          }
        } catch (error) {
          if (error.code !== 6) throw error;
          counts.duplicates += 1;
        }
      }
      try {
        await checkpoint.create({
          gmailMessageId: item.id,
          processedAt: importedAt(),
          eventCount: events.length,
          imageContentNotAnalyzed: body.hasImages,
          status: "needs_review",
        });
        counts.processed += 1;
      } catch (error) {
        if (error.code !== 6) throw error;
        counts.skipped += 1;
      }
    }
    pageToken = page.nextPageToken;
    if (pageToken && pages.has(pageToken)) throw new CollectorError("Gmail returned a repeated pagination token.");
    if (pageToken) pages.add(pageToken);
  } while (pageToken);
  return counts;
}

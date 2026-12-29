import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import test, { after, before, beforeEach } from "node:test";
import { Firestore, FieldValue } from "@google-cloud/firestore";
import { collectEvents, SENDER } from "./tools/event-collector.js";

const PROJECT_ID = "demo-rogerb-rules";
const RULES = await readFile(new URL("./firestore.rules", import.meta.url), "utf8");
const OWNER_UID = RULES.match(/request\.auth\.uid\s*==\s*"([^"]+)"/)?.[1];

if (!OWNER_UID) {
  throw new Error("Could not find the owner UID in firestore.rules.");
}

let testEnvironment;

before(async () => {
  testEnvironment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: RULES },
  });
});

after(async () => {
  await testEnvironment?.cleanup();
});

beforeEach(async () => {
  await testEnvironment.clearFirestore();
});

function validLink(overrides = {}) {
  return {
    title: "Example site",
    url: "https://example.com",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

function ownerFirestore() {
  return testEnvironment.authenticatedContext(OWNER_UID).firestore();
}

async function seedLink(linkId) {
  const timestamp = new Date("2020-01-01T00:00:00.000Z");

  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "links", linkId), {
      title: "Existing link",
      url: "https://existing.example",
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  });
}

test("anyone can read link documents and list the links collection", async () => {
  await seedLink("public-link");
  const db = testEnvironment.unauthenticatedContext().firestore();

  const link = await assertSucceeds(getDoc(doc(db, "links", "public-link")));
  const links = await assertSucceeds(getDocs(collection(db, "links")));

  assert.equal(link.exists(), true);
  assert.equal(links.size, 1);
});

test("the configured owner can create, update, and delete a valid link", async () => {
  const db = ownerFirestore();
  const linkRef = doc(db, "links", "owner-link");

  await assertSucceeds(setDoc(linkRef, validLink()));

  const created = await getDoc(linkRef);
  const createdData = created.data();
  assert.equal(created.exists(), true);
  assert.deepEqual(Object.keys(createdData).sort(), [
    "createdAt",
    "title",
    "updatedAt",
    "url",
  ]);
  assert.equal(typeof createdData.createdAt.toMillis, "function");
  assert.equal(typeof createdData.updatedAt.toMillis, "function");

  await assertSucceeds(
    updateDoc(linkRef, {
      title: "Updated site",
      createdAt: createdData.createdAt,
      updatedAt: serverTimestamp(),
    }),
  );

  const updated = await getDoc(linkRef);
  assert.equal(updated.data().title, "Updated site");
  assert.equal(
    updated.data().createdAt.toMillis(),
    createdData.createdAt.toMillis(),
  );

  await assertSucceeds(deleteDoc(linkRef));
  assert.equal((await getDoc(linkRef)).exists(), false);
});

test("anonymous users and non-owners cannot create, update, or delete links", async () => {
  const anonymousDb = testEnvironment.unauthenticatedContext().firestore();
  const nonOwnerDb = testEnvironment
    .authenticatedContext("not-the-owner")
    .firestore();

  await assertFails(
    setDoc(doc(anonymousDb, "links", "anonymous-write"), validLink()),
  );
  await assertFails(
    setDoc(doc(nonOwnerDb, "links", "non-owner-write"), validLink()),
  );

  await seedLink("protected-link");
  const protectedLink = doc(nonOwnerDb, "links", "protected-link");

  await assertFails(
    updateDoc(protectedLink, {
      title: "Unauthorized update",
      updatedAt: serverTimestamp(),
    }),
  );
  await assertFails(deleteDoc(protectedLink));
});

test("owners cannot create links that violate the schema or timestamp rules", async (t) => {
  const invalidCases = [
    {
      name: "empty title",
      createData: () => validLink({ title: "" }),
    },
    {
      name: "title over 120 characters",
      createData: () => validLink({ title: "x".repeat(121) }),
    },
    {
      name: "empty URL",
      createData: () => validLink({ url: "" }),
    },
    {
      name: "URL over 2048 characters",
      createData: () =>
        validLink({ url: `https://example.com/${"x".repeat(2048)}` }),
    },
    {
      name: "non-HTTP(S) URL",
      createData: () => validLink({ url: "ftp://example.com" }),
    },
    {
      name: "missing required field",
      createData: () => {
        const data = validLink();
        delete data.updatedAt;
        return data;
      },
    },
    {
      name: "unexpected field",
      createData: () => validLink({ extra: true }),
    },
    {
      name: "invalid field type",
      createData: () => validLink({ title: 42 }),
    },
    {
      name: "client timestamps instead of server timestamps",
      createData: () =>
        validLink({
          createdAt: new Date("2020-01-01T00:00:00.000Z"),
          updatedAt: new Date("2020-01-01T00:00:00.000Z"),
        }),
    },
  ];
  const db = ownerFirestore();

  for (const [index, invalidCase] of invalidCases.entries()) {
    await t.test(invalidCase.name, async () => {
      await assertFails(
        setDoc(
          doc(db, "links", `invalid-link-${index}`),
          invalidCase.createData(),
        ),
      );
    });
  }
});

test("owners must preserve createdAt and update updatedAt with server time", async () => {
  await seedLink("timestamp-link");
  const linkRef = doc(ownerFirestore(), "links", "timestamp-link");
  const created = await getDoc(linkRef);

  await assertFails(
    updateDoc(linkRef, {
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );
  await assertFails(
    updateDoc(linkRef, {
      updatedAt: new Date("2020-01-01T00:00:00.000Z"),
    }),
  );
});

test("all Firestore paths outside link documents are denied", async () => {
  const publicDb = testEnvironment.unauthenticatedContext().firestore();
  const ownerDb = ownerFirestore();

  await assertFails(getDoc(doc(publicDb, "profiles", "private-profile")));
  await assertFails(
    setDoc(doc(ownerDb, "profiles", "private-profile"), { value: true }),
  );
  await assertFails(
    getDoc(doc(publicDb, "links", "public-link", "metadata", "private")),
  );
});

test("only the owner can read event drafts and no browser can write them", async () => {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "eventDrafts", "item"), { title: "Private" });
  });
  const ownerDb = ownerFirestore();

  await assertSucceeds(getDoc(doc(ownerDb, "eventDrafts", "item")));
  await assertSucceeds(getDocs(collection(ownerDb, "eventDrafts")));
  await assertFails(setDoc(doc(ownerDb, "eventDrafts", "new"), { title: "New" }));
  await assertFails(updateDoc(doc(ownerDb, "eventDrafts", "item"), { title: "Changed" }));
  await assertFails(deleteDoc(doc(ownerDb, "eventDrafts", "item")));

  for (const db of [
    testEnvironment.unauthenticatedContext().firestore(),
    testEnvironment.authenticatedContext("not-the-owner").firestore(),
  ]) {
    await assertFails(getDoc(doc(db, "eventDrafts", "item")));
    await assertFails(getDocs(collection(db, "eventDrafts")));
  }
});

test("import checkpoints are denied to browser clients", async () => {
  const ownerDb = ownerFirestore();
  await assertFails(getDoc(doc(ownerDb, "gmailEventImports", "item")));
  await assertFails(setDoc(doc(ownerDb, "gmailEventImports", "item"), { value: true }));
});

test("event collector backfills and safely repeats against Firestore", async () => {
  const firestore = new Firestore({ projectId: PROJECT_ID });
  const gmail = {
    users: {
      getProfile: async () => ({ data: { emailAddress: "test@example.com" } }),
      messages: {
        list: async () => ({ data: { messages: [{ id: "existing-message" }] } }),
        get: async () => ({
          data: {
            id: "existing-message",
            payload: {
              mimeType: "text/plain",
              headers: [{ name: "From", value: SENDER }],
              body: { data: Buffer.from("Upcoming event").toString("base64url") },
            },
          },
        }),
      },
    },
  };
  const options = {
    gmail,
    firestore,
    importedAt: () => FieldValue.serverTimestamp(),
    extract: async () => [{
      title: "Test event",
      startDate: "2027-01-29",
      endDate: null,
      location: null,
      description: null,
      registrationUrl: null,
    }],
  };
  try {
    assert.equal((await collectEvents(options)).drafts, 1);
    assert.equal((await collectEvents(options)).skipped, 1);
    const drafts = await firestore.collection("eventDrafts").get();
    assert.equal(drafts.size, 1);
    assert.equal(drafts.docs[0].data().status, "needs_review");
  } finally {
    await firestore.terminate();
  }
});

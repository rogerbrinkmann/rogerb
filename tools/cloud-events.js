import { readFile } from "node:fs/promises";
import { Firestore, FieldValue } from "@google-cloud/firestore";
import { GoogleGenAI } from "@google/genai";
import { google } from "googleapis";
import { savedGmailAuth } from "./gmail-auth.js";
import { collectEvents, CollectorError, describeError } from "./event-collector.js";
import { extractGeminiEvents } from "./gemini-events.js";

async function main() {
  const project = process.env.GOOGLE_CLOUD_PROJECT;
  const location = process.env.GOOGLE_CLOUD_LOCATION;
  const model = process.env.GEMINI_MODEL;
  const tokenPath = process.env.GMAIL_TOKEN_PATH;
  if (!project || !location || !model || !tokenPath) {
    throw new CollectorError("GOOGLE_CLOUD_PROJECT, GOOGLE_CLOUD_LOCATION, GEMINI_MODEL and GMAIL_TOKEN_PATH are required.");
  }
  const auth = savedGmailAuth(JSON.parse(await readFile(tokenPath, "utf8")));
  const ai = new GoogleGenAI({ vertexai: true, project, location, apiVersion: "v1" });
  const firestore = new Firestore({ projectId: project });
  try {
    const counts = await collectEvents({
      gmail: google.gmail({ version: "v1", auth }),
      firestore,
      importedAt: () => FieldValue.serverTimestamp(),
      extract: (body) => extractGeminiEvents(ai, model, body),
    });
    console.log(JSON.stringify(counts));
  } finally {
    await firestore.terminate();
  }
}

main().catch((error) => {
  console.error(`Event collection failed: ${describeError(error)}`);
  process.exitCode = 1;
});

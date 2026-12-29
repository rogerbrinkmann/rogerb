# Agent instructions

## Project

This is a minimal JavaScript React single-page app built with Vite. The page
shows the `rogerb.de` name, Google sign-in, and user-managed public website
links. The configured owner can manage those links after signing in and see a
read-only list of upcoming events collected from newsletters.

## Required invariants

- Do not add sample links or unrelated homepage copy, sections, images, or
  controls unless the user specifies them.
- Public visitors may read documents in `links`; only the configured owner UID
  may create, update, or delete them.
- Keep `VITE_SITE_OWNER_UID` aligned with the UID in `firestore.rules`. Client
  checks only control the editor UI; Firestore rules enforce access.
- Preserve the `links` schema (`title`, `url`, `createdAt`, `updatedAt`) and
  validate HTTP(S) URLs in both the app and Firestore rules.
- Never place service-account keys, OAuth client secrets, or other private
  credentials in browser code. `VITE_*` Firebase web config is public.
- Only the configured owner UID may read `eventDrafts`; browsers may never
  write them.
- Keep all Firestore paths other than `links` and `eventDrafts` denied by
  default.
- Firebase Analytics is optional and requires `VITE_FIREBASE_MEASUREMENT_ID`;
  do not add visible Analytics-related UI.
- Surface authentication and Firestore errors to the user; do not silently
  ignore failures.
- Do not deploy to or modify a live Firebase project unless the user explicitly
  requests it.

## Validation

Run the relevant checks before finishing:

```powershell
npm test
npm run test:rules
npm run build
```

The Firestore rules tests use a local emulator with a demo project ID and
require JDK 25 or newer.

Read `README.md` for Firebase project setup, environment variables, and
deployment steps. Do not assume a Firebase project or local `.env.local` file
is present.

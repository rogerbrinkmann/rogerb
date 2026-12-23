# Agent instructions

## Project

This is a minimal JavaScript React single-page app built with Vite. Its visible
page should contain only the `rogerb.de` name and a Google sign-in button (or
sign-out button after authentication).

## Required invariants

- Do not add homepage copy, sections, links, images, content-management
  controls, or other visible UI unless the user specifies what to add.
- Never place service-account keys, OAuth client secrets, or other private
  credentials in browser code. `VITE_*` Firebase web config is public.
- Firebase Analytics is optional and requires `VITE_FIREBASE_MEASUREMENT_ID`;
  do not add visible Analytics-related UI.
- Firestore rules currently deny all reads and writes. Do not add data
  collections or relax rules until the user specifies the content and access
  requirements.
- Keep Firestore deny-by-default behavior. Do not add a permissive catch-all
  rule.
- Surface authentication errors to the user; do not silently ignore failures.
- Do not deploy to or modify a live Firebase project unless the user explicitly
  requests it.

## Validation

Run the relevant checks before finishing:

```powershell
npm test
npm run build
```

Read `README.md` for Firebase project setup and environment variables. Do not
assume a Firebase project or local `.env.local` file is present.

# Link feature specification

Status: Current behavior contract. Keep this spec in sync when changing the
public links or link-management experience.

## Goal

Let anyone view the site owner's public website links, and let only the
configured owner manage those links after Google sign-in.

## Actors and access

- **Visitor:** Can view the public links without signing in.
- **Signed-in non-owner:** Can view links but cannot create, edit, or delete
  them.
- **Configured owner:** Can manage links when the signed-in Firebase Auth UID
  matches `VITE_SITE_OWNER_UID`.

The client uses the owner UID to show or hide management controls. Firestore
rules are the access-control boundary: anyone may read `links`, only the owner
may write them, and all other Firestore paths remain denied. The owner UID in
`VITE_SITE_OWNER_UID` must match the UID enforced by `firestore.rules`.

## Requirements

### Public links

- Read link documents from the `links` collection and display them newest first
  by `createdAt`.
- Show each link's title as its label and open its URL in a new tab with safe
  `rel` attributes.
- Show no fabricated or sample links when the collection is empty.
- Reflect Firestore updates in the displayed list and surface read failures to
  the user.

### Sign-in and management

- Use Google sign-in and provide sign-out for an authenticated user.
- Show link-management controls only to the configured owner.
- Allow the owner to add, edit, and delete links.
- Confirm before deleting a link. Show success feedback after add, edit, and
  delete operations; surface authentication and Firestore failures.
- If an account is signed in but is not configured as the owner, explain that
  it can view but not manage links. If the owner UID is not configured, explain
  how to configure it.

### Link input and data

- A link has exactly these fields: `title`, `url`, `createdAt`, and `updatedAt`.
- Trim the title and URL before saving. Require a non-empty title of at most
  120 characters and a complete URL of at most 2048 characters using HTTP or
  HTTPS. Reject invalid input before attempting a write.
- Firestore rules must validate the allowed fields, field types and limits,
  HTTP(S) URL scheme, and owner authorization.
- On create, set `createdAt` and `updatedAt` using server timestamps. On edit,
  preserve `createdAt` and set `updatedAt` using a server timestamp.
- Public visitors may not create, edit, or delete links, even if they bypass the
  client UI.

## Acceptance criteria

1. A visitor can read and see links ordered newest first without signing in;
   each link opens in a new tab.
2. A signed-in non-owner can read links but sees no link-management controls
   and cannot write to Firestore.
3. The configured owner can add a valid link, edit its title or URL, and delete
   it after confirmation.
4. Blank or over-limit titles, blank or over-limit URLs, malformed URLs, and
   non-HTTP(S) URLs are rejected without writing a document.
5. Created documents contain only the defined schema fields and use server
   timestamps. Editing preserves `createdAt` and updates `updatedAt`.
6. Firestore rules allow public reads and owner-only writes to `links`; writes
   from any other user and reads or writes to other paths are denied.
7. Authentication and Firestore failures are communicated to the user rather
   than silently ignored.

## Out of scope

- Private or non-link content and writes by public visitors or non-owners.
- Sample links, unrelated homepage sections, or Analytics-related UI.
- Deploying to or modifying a live Firebase project without explicit approval.

## Verification

- Run `npm test`, `npm run test:rules`, and `npm run build`.
- The Firestore Emulator tests cover public reads, owner-only writes, schema and
  timestamp constraints, and default-deny paths. Continue to verify client
  behavior when changing the link experience.

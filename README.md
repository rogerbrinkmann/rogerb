# rogerb.de

A minimal React app built with Vite. Public visitors can see the web links
stored in Cloud Firestore. The signed-in site owner can add, edit, and delete
those links. No sample links are included.

Google sign-in uses Firebase Authentication. Firestore rules allow anyone to
read link entries, but only the configured owner UID can change them. The
owner also sees upcoming events collected from newsletters (read-only; no one
else can read them). All other Firestore paths are denied.

## Run locally

You need Node.js 22.12 or newer and an npm-enabled terminal.

```powershell
npm install
Copy-Item .env.example .env.local
```

Fill in the Firebase web app values in `.env.local` and complete the owner UID
setup below. Restart the Vite server after changing environment variables.

```powershell
npm run dev
```

Run the checks:

```powershell
npm test
npm run test:rules
npm run build
```

`npm run test:rules` requires a JDK 25 or newer and runs the Firestore
security-rule tests against a local emulator using a demo project ID. It does
not deploy to or modify a live Firebase project.

## Set up Google Cloud and Firebase

### 1. Create a Firebase project

1. Open the [Firebase Console](https://console.firebase.google.com/) and create
   a project. A Firebase project is also a Google Cloud project; use this same
   project throughout setup.
2. Keep the project on the **Spark (no-cost) plan**. Google Analytics is
   optional.
3. If you need to inspect project settings in Google Cloud, select the same
   project in the [Google Cloud Console](https://console.cloud.google.com/).
   Do not create a second project just for OAuth or Hosting.

### 2. Register the web app and add its configuration

1. In Firebase, open **Project overview** and select **Add app** > **Web**.
2. Register the app and copy its Firebase web configuration.
3. Put the matching values in `.env.local`:

   | Firebase web config field | `.env.local` variable |
   | --- | --- |
   | `apiKey` | `VITE_FIREBASE_API_KEY` |
   | `authDomain` | `VITE_FIREBASE_AUTH_DOMAIN` |
   | `projectId` | `VITE_FIREBASE_PROJECT_ID` |
   | `storageBucket` | `VITE_FIREBASE_STORAGE_BUCKET` |
   | `messagingSenderId` | `VITE_FIREBASE_MESSAGING_SENDER_ID` |
   | `appId` | `VITE_FIREBASE_APP_ID` |
   | `measurementId` | `VITE_FIREBASE_MEASUREMENT_ID` |

   Firebase web config and Measurement ID are public client settings, not
   passwords. Never put service-account keys, private OAuth client secrets, or
   other credentials in this React app. Analytics initializes only when the
   Measurement ID is present and the browser supports it.

### 3. Enable Google sign-in

1. In Firebase, open **Authentication** and choose **Get started** if needed.
2. Under **Sign-in method** or **Sign-in providers**, enable **Google** and
   select a support email.
3. Under **Authentication** > **Settings** > **Authorized domains**, ensure
   `localhost`, `rogerb.de`, and your Firebase Hosting domain are listed.

For the standard Firebase Google provider, Firebase manages the web OAuth
client configuration. You do not need a service account, an OAuth client
secret in the app, or additional Google API scopes.

### 4. Install and configure the Firebase CLI

```powershell
npm install --global firebase-tools
firebase login
firebase use --add
```

Select your Firebase project in `firebase use --add` and use `default` as the
local alias. The repository already contains `firebase.json`, so you do not
need to run `firebase init`.

### 5. Create Firestore and configure the owner

1. In Firebase, open **Firestore Database** and create a database using the
   standard edition. Choose a location near your users; the database location
   cannot be changed later.
2. In Firebase **Authentication** > **Users**, copy the UID for your Google
   account.
3. Add that same UID to `.env.local`:

   ```text
   VITE_SITE_OWNER_UID=your-firebase-auth-uid
   ```

4. In `firestore.rules`, replace `REPLACE_WITH_YOUR_GOOGLE_UID` with that UID.
   The environment variable only controls whether the editor is shown; the
   Firestore rule is the actual access-control boundary.
5. Deploy the rules:

   ```powershell
   firebase deploy --only firestore:rules
   ```

The `links` collection stores documents with `title`, `url`, `createdAt`, and
`updatedAt`. Visitors can read these public links. Only the matching Firebase
Auth UID can add, edit, or delete them. No example data is seeded.

### 6. Deploy the site

```powershell
npm test
npm run build
firebase deploy --only hosting
```

The site will be available at `https://rogerb.de`. Firebase Hosting serves the
build from `dist`; re-run the build and deploy command after each code change.

### GitHub Actions CI and deployment

The CI workflow runs unit tests, Firestore emulator tests, a site build and a
job container build on pull
requests and pushes to `main`. For a push to `main`, it checks the required
production configuration and saves the built site as an artifact. Deployment
is disabled until the repository variable `ENABLE_PRODUCTION_DEPLOY` is set to
`true`. When enabled, a push to `main` automatically deploys after all checks
pass; pull requests do not deploy. The workflow deploys `firestore.rules` from
the same commit and then that artifact to Hosting. It then builds the event
collector from that commit, pushes it to Artifact Registry tagged with the
commit SHA, and updates the image of the existing `event-collector` Cloud Run
job. It does not run the job, change its settings or deploy indexes.

To configure deployment:

1. In GitHub repository **Settings** > **Environments**, create `production`.
   Add a required reviewer and restrict deployment to `main`. Disable
   administrator bypass if available. Configure branch protection or a ruleset
   for `main` to require the **Test and build** check before merging. Required
   reviewers depend on repository visibility and GitHub plan; if they are not
   available, do not enable automatic deployment.
2. In **Settings** > **Secrets and variables** > **Actions** > **Variables**,
   add repository variables for the `VITE_FIREBASE_*` settings listed above and
   `VITE_SITE_OWNER_UID`. The API key, auth domain, project ID, app ID, and owner
   UID are required; the others are optional. These values are public build
   configuration, not private credentials. The owner UID must match
   `firestore.rules`.
3. Configure Google Cloud Workload Identity Federation for GitHub Actions using
   a dedicated service account with these roles. Do not create a
   service-account key.

   - Firebase Hosting Admin (`roles/firebasehosting.admin`)
   - Firebase Rules Admin (`roles/firebaserules.admin`)
   - Service Usage Consumer (`roles/serviceusage.serviceUsageConsumer`)
   - Cloud Datastore Index Admin (`roles/datastore.indexAdmin`), so the CLI can
     look up the database; it grants no access to documents

   To update the job, first complete [Cloud setup](#cloud-setup) with an
   Artifact Registry repository `jobs` and a job `event-collector`, both in
   `europe-west1`. Then grant the deployment account these roles only on the
   named resource, not on the project:

   - Artifact Registry Writer (`roles/artifactregistry.writer`) on `jobs`
   - Cloud Run Developer (`roles/run.developer`) on the `event-collector` job
   - Service Account User (`roles/iam.serviceAccountUser`) on the job's service
     account

   Anyone who can deploy through this workflow can change the code that reads
   Gmail, so restrict who can merge and approve.

   Map `google.subject` to `assertion.sub` and `attribute.repository_id` to
   `assertion.repository_id`. Restrict the provider to this repository's
   immutable GitHub owner and repository IDs, the `main` ref, the `push` event,
   the `production` environment, and this workflow. For example, replace the
   ID placeholders in this provider condition:

   ```text
   assertion.repository_owner_id == 'OWNER_ID' &&
   assertion.repository_id == 'REPOSITORY_ID' &&
   assertion.ref == 'refs/heads/main' &&
   assertion.event_name == 'push' &&
   assertion.environment == 'production' &&
   assertion.workflow_ref == 'rogerbrinkmann/rogerb/.github/workflows/ci.yml@refs/heads/main'
   ```

   Grant `roles/iam.workloadIdentityUser` on the service account only to the
   pool principal set matching `attribute.repository_id` for this repository.
   See Google's [deployment pipeline federation guide](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines)
   for the provider and service-account setup.
4. Add repository variables `GCP_WORKLOAD_IDENTITY_PROVIDER` (the provider's
   full resource name) and `GCP_DEPLOY_SERVICE_ACCOUNT` (the service account
   email). Ensure the service account belongs to the project identified by
   `VITE_FIREBASE_PROJECT_ID`.
5. After verifying the federation restrictions and variables, make sure no
   workflow runs are in progress and set the repository variable
   `ENABLE_PRODUCTION_DEPLOY` to `true`. A subsequent push to `main` deploys
   automatically after the checks pass. Leave the variable unset or set it to
   `false` to disable deployment.

The workflow compares the configured owner UID with the repository's rules
before deploying them. A deployment replaces any rules edited in the Firebase
Console, and approving or re-running an older run restores its older rules, so
review rule changes before merging and approve only the latest run.

Firebase Analytics collects website usage data and sends it to Google. Check
the privacy and consent requirements that apply to your visitors before
deploying with Analytics enabled.

The project stays on the Spark plan as long as you do not upgrade it. Firebase
Hosting currently includes up to 10 GB of stored content and 10 GB/month of CDN
data transfer at no cost. Cloud Firestore's free quota for one database per
project currently includes 1 GiB of stored data, 50,000 document reads/day,
20,000 writes/day, and 20,000 deletes/day. These limits can change; check the
official [Hosting pricing and quotas](https://firebase.google.com/docs/hosting/usage-quotas-pricing)
and [Firestore pricing](https://firebase.google.com/docs/firestore/pricing)
before launch.

## Automated private event collection

The Cloud Run job in `tools/cloud-events.js` reads all Gmail messages from
`ffwpu-europe@europeanoffice.ccsend.com` (including archived, spam, and trash)
without changing them, and sends their text and HTML-derived text and links to
the configured Vertex AI Gemini model. It stores candidates in `eventDrafts`
with `status: "needs_review"`; it does not publish events. The website lists
upcoming and undated drafts to the signed-in owner only. All other browser
access to `eventDrafts`, and all access to `gmailEventImports` (the record of
completed messages), is denied. Automated tests use mocks and the demo Firestore
emulator; they never connect to Gmail or a live project.

The job sends the **full text of each newsletter**, including any personal
information or tracking links in it, to Vertex AI. When an event date is
missing, the model can select an event-specific HTTP(S) link from the newsletter
and use URL Context to inspect up to five unique pages per email. Only links
present in the email with HTTP(S) and non-local hostnames are eligible; IP
literal hosts, embedded credentials, non-default ports, and local/test names
are rejected, and nested links are not followed. The page text is also sent to
Vertex AI, treated as untrusted input, and used only to fill missing dates. It
does not store raw email bodies or page text in Firestore or intentionally log
them. Choose a suitable Google Cloud region, review Vertex AI data handling and
Gmail restricted-scope policies before running, and ensure the Gmail account
owner has authorized this use. The model can miss events or invent details;
every draft requires review. Images are not sent to the model or analyzed. A
processed message containing images is marked `imageContentNotAnalyzed: true`;
every checkpoint is marked `needs_review` even when no candidates were found.
Emails with no readable text or text over 500 KB fail rather than being silently
truncated.

Each draft stores a title, optional dates (`YYYY-MM-DD`), location, description,
registration URL, source checkpoint ID, review status, and server timestamp.
The source checkpoint stores the Gmail message ID. Repeated runs skip completed
messages. Draft creation and conservative duplicate matching are transactional.
The collector merges only highly similar titles with compatible locations and
non-conflicting dates, plus either a shared registration URL or a matching
start/end date. If such a match has a missing date, the collector can fill that
date without replacing a known one. Similar but distinct events can still be
separate, and yearly events with conflicting dates remain separate; review
drafts for both missed and false matches. Failed messages have no checkpoint and
are retried; drafts created before failure are retained. The job does not
replace existing titles, descriptions, locations, registration URLs, or review
status. To retry a completed message after reviewing the implications, remove
its checkpoint using an authorized server tool or Firebase Console; existing
drafts are not replaced.

### Gmail authorization

The job cannot open a browser, so create its refresh token once with Google's
[OAuth 2.0 Playground](https://developers.google.com/oauthplayground):

1. Enable the **Gmail API**. In Google Auth platform, configure the consent
   screen and add `https://www.googleapis.com/auth/gmail.readonly` under Data
   Access. For a personal Gmail account choose **External**.
2. Create an OAuth client of type **Web application** with the authorized
   redirect URI `https://developers.google.com/oauthplayground`.
3. In the Playground's settings (gear icon), select **Use your own OAuth
   credentials**, enter that client's ID and secret, and keep access type
   **Offline**. With the Playground's default credentials, refresh tokens are
   revoked after 24 hours.
4. In step 1 enter the `gmail.readonly` scope above, authorize with the Gmail
   account that receives the newsletter, then in step 2 select **Exchange
   authorization code for tokens** and copy the refresh token.
5. In the Secret Manager console, create a secret with this value:

   ```json
   {
     "type": "authorized_user",
     "client_id": "YOUR_CLIENT_ID",
     "client_secret": "YOUR_CLIENT_SECRET",
     "refresh_token": "YOUR_REFRESH_TOKEN"
   }
   ```

Afterwards, remove the Playground redirect URI from the OAuth client. Never put
the client secret or token in Git, `src`, `public`, `VITE_*` variables, container
images, logs, or command-line arguments. Refresh tokens of an External app in
Testing status expire after seven days. If a token expires or is revoked,
authorize again and add a new secret version.

### Cloud setup

Provisioning and deployment are separate actions and are not performed by tests.
Cloud Run, Cloud Scheduler, Secret Manager, Vertex AI, image storage/builds and
Firestore can require billing or incur charges. Check Gmail's restricted-scope
verification and server-side security-assessment requirements for your use before
deploying. The deployment project must have access to the target Firestore default
database; the current job uses the same project for Vertex AI and Firestore.

1. Enable the Cloud Run, Cloud Scheduler, Secret Manager, Vertex AI and Gmail
   APIs, plus Cloud Build and Artifact Registry if building with Google Cloud.
2. Create a dedicated job service account with the necessary Firestore data and
   Vertex AI permissions, and Secret Manager Secret Accessor **on the Gmail
   secret only**. Server SDKs use IAM and bypass Firestore rules; Firestore IAM
   permissions can allow access to other collections too. Do not use a
   service-account key.
3. Create the Gmail token as described in [Gmail authorization](#gmail-authorization),
   store it as a Secret Manager secret, and mount it read-only in the Cloud Run
   job, for example at `/secrets/gmail/token.json`.
4. Build the provided `Dockerfile` into Artifact Registry and create a Cloud Run
   **job** using the dedicated service account and mounted secret. `.dockerignore`
   and `.gcloudignore` allowlist only the job files, excluding the sample `.eml`,
   local configuration, and credentials from Docker and gcloud source uploads.
   Review the source-upload list before building with any other tool. Set:

   | Environment variable | Value |
   | --- | --- |
   | `GOOGLE_CLOUD_PROJECT` | Firebase/Vertex AI project ID |
   | `GOOGLE_CLOUD_LOCATION` | Vertex AI location, such as `eu` |
   | `GEMINI_MODEL` | A Gemini model available in that location, such as `gemini-3.8-flash` |
   | `GMAIL_TOKEN_PATH` | Mounted secret path, such as `/secrets/gmail/token.json` |

   Configure one task per execution and a suitable timeout. Logs contain counts
   and error reasons, not subjects or bodies. A failure logs
   `Event collection failed:` followed by the job's own message, or only the
   type, code and status for library errors. Check permissions, token
   validity and model availability when a job fails.
5. After checking costs and permissions, use the job's **Triggers** tab to add a
   daily Cloud Scheduler trigger. Give its separate invoker service account
   permission to execute this job only. Configure Cloud Monitoring alerts for
   failed executions and review them; alerting is not created automatically.
   Scheduler retries or overlapping runs may repeat Gmail and model calls, but
   atomic document creation prevents overwriting existing drafts and checkpoints.

The job needs no machine running after deployment. The initial job, scheduling
and alerts must be set up by hand; afterwards the GitHub Actions deployment can
update the job's image. The website has no event
review or editing controls. Deploy `firestore.rules` before the site (the
GitHub Actions deployment does this), or the owner sees a permission error
instead of events.

## Official setup references

- [Firebase: Google sign-in for web](https://firebase.google.com/docs/auth/web/google-signin)
- [Firebase: Cloud Firestore quickstart](https://firebase.google.com/docs/firestore/quickstart)
- [Firebase: Security Rules](https://firebase.google.com/docs/firestore/security/get-started)
- [Firebase: Hosting quickstart](https://firebase.google.com/docs/hosting/quickstart)
- [Firebase CLI reference](https://firebase.google.com/docs/cli)


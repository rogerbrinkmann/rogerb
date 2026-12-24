# rogerb.de

A minimal React app built with Vite. Public visitors can see the web links
stored in Cloud Firestore. The signed-in site owner can add, edit, and delete
those links. No sample links are included.

Google sign-in uses Firebase Authentication. Firestore rules allow anyone to
read link entries, but only the configured owner UID can change them. All
other Firestore paths are denied.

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

### GitHub Actions CI and Hosting deployment

The CI workflow runs unit tests, Firestore emulator tests, and a build on pull
requests and pushes to `main`. For a push to `main`, it checks the required
production configuration and saves the built site as an artifact. Deployment
is disabled until the repository variable `ENABLE_PRODUCTION_DEPLOY` is set to
`true`. When enabled, the workflow deploys that same artifact to Hosting after
the `production` environment approves the job. It never deploys Firestore rules.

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
   configuration, not private credentials. The owner UID must match both
   `firestore.rules` and the rules already deployed to Firebase.
3. Configure Google Cloud Workload Identity Federation for GitHub Actions using
   a dedicated service account with the Firebase Hosting Admin role
   (`roles/firebasehosting.admin`). Do not create a service-account key.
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
5. After verifying the reviewer protection, federation restrictions, and
   variables, make sure no workflow runs are in progress and set the repository
   variable `ENABLE_PRODUCTION_DEPLOY` to `true`. A subsequent push to `main`
   runs the checks and requests approval before deploying. Leave the variable
   unset or set it to `false` to disable deployment.

The workflow compares the configured owner UID with the repository's rules;
it cannot verify which rules are deployed. Deploy rule changes separately and
deliberately. Do not approve a Hosting deployment until the deployed rules and
owner configuration are aligned.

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

## Official setup references

- [Firebase: Google sign-in for web](https://firebase.google.com/docs/auth/web/google-signin)
- [Firebase: Cloud Firestore quickstart](https://firebase.google.com/docs/firestore/quickstart)
- [Firebase: Security Rules](https://firebase.google.com/docs/firestore/security/get-started)
- [Firebase: Hosting quickstart](https://firebase.google.com/docs/hosting/quickstart)
- [Firebase CLI reference](https://firebase.google.com/docs/cli)


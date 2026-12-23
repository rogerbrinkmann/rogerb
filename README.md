# rogerb.de

A minimal React app built with Vite. The page shows only **rogerb.de** and a
Google sign-in button (which becomes a sign-out button after authentication).
No homepage content or Firestore-backed features have been added.

The app uses Firebase Authentication for Google sign-in. Firestore is prepared
for future use, but its current rules deny every read and write until you
specify what content should be stored and who should access it.

## Run locally

You need Node.js 22.12 or newer and an npm-enabled terminal.

```powershell
npm install
Copy-Item .env.example .env.local
```

Set the Firebase web app values in `.env.local` as described below, then start
the app:

```powershell
npm run dev
```

Run the checks:

```powershell
npm test
npm run build
```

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

   Firebase web config is public client configuration, not a password. Never
   put service-account keys, private OAuth client secrets, or other
   credentials in this React app. Since you enabled Google Analytics, copy
   the `measurementId` too. Analytics initializes only when that value is
   present and the browser supports it.

### 3. Enable Google sign-in

1. In Firebase, open **Authentication** and choose **Get started** if needed.
2. Under **Sign-in method** or **Sign-in providers**, enable **Google** and
   select a support email.
3. Open **Authentication** > **Settings** > **Authorized domains**. Make sure
   `localhost` and your eventual Hosting domain (`<project-id>.web.app`) are
   listed. Add a custom domain here too if you use one.
4. If Google Cloud asks you to configure **Google Auth Platform** branding or
   audience, provide the app name and support email and follow its test-user
   prompts. The app requests only the standard Google profile and email needed
   for sign-in.

For the standard Firebase Google provider, Firebase manages the web OAuth
client configuration. You do not need a service account, an OAuth client
secret in the app, or additional Google API scopes.

### 4. Set up Firestore (for future content)

1. In Firebase, open **Firestore Database** and create a database using the
   standard edition. Choose a location near your users; the database location
   cannot be changed later.
2. The current [firestore.rules](./firestore.rules) deny all reads and writes.
   Keep them that way until the content and access rules have been specified.

The app does not currently read or write Firestore documents.

Firebase Analytics collects website usage data and sends it to Google. Check
the privacy and consent requirements that apply to your visitors before
deploying with Analytics enabled.

### 5. Install and configure the Firebase CLI

```powershell
npm install --global firebase-tools
firebase login
firebase use --add
```

Select your Firebase project in `firebase use --add` and use `default` as the
local alias. The repository already contains `firebase.json`, so you do not
need to run `firebase init`.

### 6. Deploy free Firebase Hosting

```powershell
npm test
npm run build
firebase deploy
```

`firebase deploy` publishes the built `dist` folder and the deny-all Firestore
rules. Your site will be available at `https://<project-id>.web.app`; confirm
that hostname is in Firebase Authentication's authorized domains.

The project stays on the Spark plan as long as you do not upgrade it. Firebase
Hosting currently includes up to 10 GB of stored content and 10 GB/month of CDN
data transfer at no cost. Cloud Firestore's free quota for one database per
project currently includes 1 GiB of stored data, 50,000 document reads/day,
20,000 writes/day, and 20,000 deletes/day. These limits can change; check the
official [Hosting pricing and quotas](https://firebase.google.com/docs/hosting/usage-quotas-pricing)
and [Firestore pricing](https://firebase.google.com/docs/firestore/pricing)
before launch.

## GitHub Pages (optional)

The existing GitHub Pages workflow also builds the app. Add the public
`VITE_FIREBASE_*` values as repository Actions Variables under **Settings** >
**Secrets and variables** > **Actions** > **Variables**. Add the GitHub Pages
hostname to Firebase Authentication's authorized domains. Firebase Hosting
remains the primary deployment path.

## Official setup references

- [Firebase: Google sign-in for web](https://firebase.google.com/docs/auth/web/google-signin)
- [Firebase: Cloud Firestore quickstart](https://firebase.google.com/docs/firestore/quickstart)
- [Firebase: Security Rules](https://firebase.google.com/docs/firestore/security/get-started)
- [Firebase: Hosting quickstart](https://firebase.google.com/docs/hosting/quickstart)
- [Firebase CLI reference](https://firebase.google.com/docs/cli)

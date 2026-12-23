import { getAnalytics, isSupported } from "firebase/analytics";
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const environment = import.meta.env;
const firebaseConfig = {
  apiKey: environment.VITE_FIREBASE_API_KEY?.trim(),
  authDomain: environment.VITE_FIREBASE_AUTH_DOMAIN?.trim(),
  projectId: environment.VITE_FIREBASE_PROJECT_ID?.trim(),
  storageBucket: environment.VITE_FIREBASE_STORAGE_BUCKET?.trim(),
  messagingSenderId: environment.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim(),
  appId: environment.VITE_FIREBASE_APP_ID?.trim(),
  measurementId: environment.VITE_FIREBASE_MEASUREMENT_ID?.trim(),
};

const requiredConfigFields = ["apiKey", "authDomain", "projectId", "appId"];
export const firebaseConfigured = requiredConfigFields.every((field) =>
  Boolean(firebaseConfig[field]),
);
export const ownerUid = environment.VITE_SITE_OWNER_UID?.trim() || "";

const app = firebaseConfigured ? initializeApp(firebaseConfig) : null;

export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;

let analyticsInitialization;

export function initializeFirebaseAnalytics() {
  if (!app || !firebaseConfig.measurementId) {
    return Promise.resolve(null);
  }

  if (!analyticsInitialization) {
    analyticsInitialization = isSupported()
      .then((supported) => (supported ? getAnalytics(app) : null))
      .catch((error) => {
        console.error("Firebase Analytics initialization failed.", error);
        return null;
      });
  }

  return analyticsInitialization;
}

import { useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { auth, initializeFirebaseAnalytics } from "./firebase.js";
import { getFirebaseAuthErrorMessage } from "./authMessages.js";

const GOOGLE_PROVIDER = new GoogleAuthProvider();

export default function App() {
  const [user, setUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(Boolean(auth));
  const [isBusy, setIsBusy] = useState(false);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    void initializeFirebaseAnalytics();
  }, []);

  useEffect(() => {
    if (!auth) {
      setIsAuthLoading(false);
      return undefined;
    }

    return onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setIsAuthLoading(false);
        setAuthError("");
      },
      (error) => {
        setAuthError(getFirebaseAuthErrorMessage(error));
        setIsAuthLoading(false);
      },
    );
  }, []);

  async function handleAuthAction() {
    setAuthError("");

    if (!auth) {
      setAuthError("Firebase is not configured. Add the web app settings to .env.local.");
      return;
    }

    setIsBusy(true);

    try {
      if (user) {
        await signOut(auth);
      } else {
        await signInWithPopup(auth, GOOGLE_PROVIDER);
      }
    } catch (error) {
      setAuthError(getFirebaseAuthErrorMessage(error));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <main className="landing-page">
      <h1 className="site-name">rogerb.de</h1>
      <button
        className="auth-button"
        type="button"
        onClick={handleAuthAction}
        disabled={isAuthLoading || isBusy}
      >
        {user ? "Sign out" : "Sign in with Google"}
      </button>
      {authError && (
        <p className="auth-error" role="alert">
          {authError}
        </p>
      )}
    </main>
  );
}

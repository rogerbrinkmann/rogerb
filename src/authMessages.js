const AUTH_ERROR_MESSAGES = {
  "auth/unauthorized-domain":
    "This site is not authorized for Google sign-in. Add its hostname to Firebase Authentication's authorized domains.",
  "auth/popup-blocked":
    "Your browser blocked the Google sign-in window. Allow popups for this site and try again.",
  "auth/popup-closed-by-user": "Google sign-in was cancelled.",
};

export function getFirebaseAuthErrorMessage(error) {
  const code = typeof error?.code === "string" ? error.code : "";

  if (AUTH_ERROR_MESSAGES[code]) {
    return AUTH_ERROR_MESSAGES[code];
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "Google sign-in failed. Please try again.";
}

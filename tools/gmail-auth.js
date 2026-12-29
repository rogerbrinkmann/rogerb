import { google } from "googleapis";
import { CollectorError } from "./event-collector.js";

export function savedGmailAuth(credentials) {
  if (
    credentials?.type !== "authorized_user" ||
    !credentials.client_id ||
    !credentials.client_secret ||
    !credentials.refresh_token
  ) {
    throw new CollectorError("Invalid Gmail token secret. Authorize again and update it.");
  }
  const auth = new google.auth.OAuth2({
    clientId: credentials.client_id,
    clientSecret: credentials.client_secret,
  });
  auth.setCredentials({ refresh_token: credentials.refresh_token });
  return auth;
}

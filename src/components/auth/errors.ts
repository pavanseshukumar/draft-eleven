import { FirebaseError } from "firebase/app";

const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "That email and password don't match an account.",
  "auth/wrong-password": "That email and password don't match an account.",
  "auth/user-not-found": "That email and password don't match an account.",
  "auth/email-already-in-use": "There is already an account with this email. Sign in instead.",
  "auth/invalid-email": "Check the email address.",
  "auth/weak-password": "Use a longer password: at least 6 characters.",
  "auth/password-does-not-meet-requirements": "That password is too simple. Try a longer one.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes, or reset your password.",
  "auth/network-request-failed": "No connection. Check your internet and try again.",
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site and try again.",
  "auth/user-disabled": "This account has been turned off.",
  "auth/operation-not-allowed": "This way of signing in isn't turned on yet.",
  "auth/unauthorized-domain": "Google sign-in isn't allowed from this address yet.",
  "auth/account-exists-with-different-credential": "You already have an account with this email. Sign in the way you did before.",
  "auth/requires-recent-login": "For safety, sign out, sign in again and then try this.",
};

/** What to tell the player, or null when they simply closed the Google window. */
export function authMessage(e: unknown): string | null {
  const code = e instanceof FirebaseError ? e.code : "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return null;
  return MESSAGES[code] ?? "That didn't work. Try again.";
}

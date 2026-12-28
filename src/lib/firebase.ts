"use client";

import { getApps, initializeApp } from "firebase/app";
import { browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth, type Auth } from "firebase/auth";

/** These identify the project and are public. Access is controlled by sign-in and the database rules. */
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
};

export const accountsConfigured = Object.values(config).every(Boolean);

export const firebaseApp = () => getApps()[0] ?? initializeApp(config);

let auth: Auth | null = null;

export function firebaseAuth(): Auth {
  if (!auth) {
    // By default the sign-in is kept in IndexedDB, which another tab can lock, above all one the phone has
    // put to sleep. Firebase then takes the player for signed out. Local storage has no locks. IndexedDB
    // stays in the list so that earlier sign-ins are found, and moved over.
    auth = initializeAuth(firebaseApp(), {
      persistence: [browserLocalPersistence, indexedDBLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
    const emulator = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;
    if (emulator) connectAuthEmulator(auth, emulator, { disableWarnings: true });
  }
  return auth;
}

/** Only signed-in pages need the database, so it is loaded when first used. */
export async function firebaseDatabase() {
  const sdk = await import("firebase/database");
  return { ...sdk, db: sdk.getDatabase(firebaseApp()) };
}

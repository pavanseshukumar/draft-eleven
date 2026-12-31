"use client";

import { useSyncExternalStore } from "react";
import { INSTALL_CHANGED } from "./install-script";

/** What Chrome, Edge and Samsung Internet hand over when the app can be installed. It works once. */
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    installPrompt?: InstallPrompt | null;
  }
}

/** How this device can install the app: by asking the browser, or by hand from a menu. Null when it is installed, or can't be. */
export type InstallWay = "prompt" | "ios" | "android" | null;

function installWay(): InstallWay {
  const { userAgent, maxTouchPoints } = navigator;
  if (window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone)) return null;
  if (window.installPrompt) return "prompt";
  // Null rather than missing: it was used, or the app has just been installed.
  if (window.installPrompt === null) return null;
  // iPads say they are Macs, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return "ios";
  return /Android/.test(userAgent) ? "android" : null;
}

const subscribe = (listener: () => void) => {
  window.addEventListener(INSTALL_CHANGED, listener);
  return () => window.removeEventListener(INSTALL_CHANGED, listener);
};

export const useInstallWay = () => useSyncExternalStore<InstallWay>(subscribe, installWay, () => null);

/** Opens the browser's own question. */
export async function askToInstall() {
  const event = window.installPrompt;
  if (!event) return;
  await event.prompt();
  await event.userChoice;
  // The browser sends a new one if the answer was no.
  if (window.installPrompt === event) window.installPrompt = null;
  window.dispatchEvent(new Event(INSTALL_CHANGED));
}

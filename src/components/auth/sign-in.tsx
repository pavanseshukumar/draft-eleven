"use client";

import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Screen, Wordmark } from "@/components/layout/screen";
import { Button } from "@/components/ui/button";
import { Field, FormError, PasswordField } from "@/components/ui/field";
import { MAX_NAME_LENGTH } from "@/domain/names";
import { parseCode } from "@/domain/party/party";
import { firebaseAuth } from "@/lib/firebase";
import { authMessage } from "./errors";

/** Google's own mark, in its own colours, as their guidelines ask. */
const GoogleMark = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

export function SignIn({ onNamed }: { onNamed: () => void }) {
  const room = parseCode(/^\/party\/([^/]+)/.exec(usePathname())?.[1] ?? "");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const withEmail = () =>
    run(async () => {
      if (!creating) return signInWithEmailAndPassword(firebaseAuth(), email.trim(), password);
      const { user } = await createUserWithEmailAndPassword(firebaseAuth(), email.trim(), password);
      await updateProfile(user, { displayName: name.trim() });
      onNamed();
    });

  const reset = () => {
    if (!email.trim()) return setError("Type your email above first, then tap Forgot password.");
    run(async () => {
      await sendPasswordResetEmail(firebaseAuth(), email.trim());
      toast("If that email has an account, a reset link is on its way.");
    });
  };

  return (
    <Screen
      fit
      top={<div className="mx-auto"><Wordmark /></div>}
      header={
        <div className="mx-auto max-w-md text-center sm:short:max-w-none">
          <h1 className="text-3xl short:text-2xl">{room ? <>You&apos;re invited to room {room}</> : "Cricket games to play with friends"}</h1>
          <p className="mt-3 text-lg text-balance short:hidden">
            {room ? "Sign in to take your place." : "Draft an XI from real teams, or settle it with trump cards and noughts and crosses."}
          </p>
        </div>
      }
    >
      <div className="mx-auto max-w-md pt-3 short:pt-1">
        <Button variant="soft" size="lg" className="w-full sm:w-full short:h-12" disabled={busy} onClick={() => run(() => signInWithPopup(firebaseAuth(), new GoogleAuthProvider()))}>
          <GoogleMark /> Continue with Google
        </Button>

        <h2 className="mt-6 mb-3 text-center text-xl short:mt-4 short:mb-2">{creating ? "Create an account with email" : "Or sign in with email"}</h2>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            withEmail();
          }}
        >
          {creating && (
            <Field label="Your name, as friends will see it" value={name} maxLength={MAX_NAME_LENGTH} required autoComplete="nickname" className="short:h-12" onChange={(e) => setName(e.target.value)} />
          )}
          <Field label="Email" type="email" value={email} required autoComplete="email" className="short:h-12" onChange={(e) => setEmail(e.target.value)} />
          <PasswordField
            label="Password"
            value={password}
            required
            minLength={creating ? 6 : undefined}
            className="short:h-12"
            autoComplete={creating ? "new-password" : "current-password"}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && <FormError>{error}</FormError>}
          <Button type="submit" size="lg" className="w-full sm:w-full short:h-12" disabled={busy}>
            {busy ? "One moment…" : creating ? "Create account" : "Sign in"}
          </Button>
        </form>
        <div className="mt-1 flex flex-wrap justify-center gap-x-8">
          <button
            type="button"
            className="link min-h-11 font-medium"
            onClick={() => {
              setCreating(!creating);
              setError(null);
            }}
          >
            {creating ? "I already have an account" : "Create an account"}
          </button>
          {!creating && <button type="button" className="link min-h-11 text-quiet" disabled={busy} onClick={reset}>Forgot password</button>}
        </div>
      </div>
    </Screen>
  );
}

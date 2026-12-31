"use client";

import { deleteUser, sendPasswordResetEmail, signOut } from "firebase/auth";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { AppScreen } from "@/components/layout/app-screen";
import { InstallButton } from "@/components/layout/install-button";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Confirm } from "@/components/ui/sheet";
import { MAX_NAME_LENGTH } from "@/domain/names";
import { firebaseAuth } from "@/lib/firebase";
import { deleteAccountData } from "@/persistence/history";
import { useAccount } from "./auth-provider";
import { authMessage } from "./errors";

/** Firebase only deletes an account soon after signing in. Checked first, so the history isn't lost without the account. */
const RECENT_MS = 4 * 60_000;

export function AccountPage() {
  const { account, rename } = useAccount();
  const [name, setName] = useState(account.name);
  const [busy, setBusy] = useState(false);

  const run = async (f: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await f();
      if (done) toast(done);
    } catch (e) {
      toast(e instanceof Error && e.name === "Error" ? e.message : (authMessage(e) ?? "That didn't work. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    run(async () => {
      const user = firebaseAuth().currentUser!;
      const signedInAt = Date.parse(user.metadata.lastSignInTime ?? "");
      if (!(Date.now() - signedInAt < RECENT_MS)) throw new Error("For safety, sign out, sign in again and then delete the account.");
      await deleteAccountData(user.uid);
      await deleteUser(user);
    }, "Your account and history are deleted.");

  return (
    <AppScreen header={<><h1 className="text-3xl break-words">{account.name}</h1>{account.email && <p className="mt-2 text-lg break-all">{account.email}</p>}</>}>
      <div className="max-w-md pt-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(() => rename(name), "Name saved.");
          }}
        >
          <Field label="Name friends see" value={name} maxLength={MAX_NAME_LENGTH} required autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
          <Button type="submit" className="mt-3" disabled={busy || !name.trim() || name.trim() === account.name}>Save name</Button>
        </form>

        <div className="mt-10 flex flex-wrap gap-2">
          <InstallButton variant="soft" label="Install the app" />
          <Button variant="soft" disabled={busy} onClick={() => run(() => signOut(firebaseAuth()))}>Sign out</Button>
          {account.hasPassword && account.email && (
            <Button variant="soft" disabled={busy} onClick={() => run(() => sendPasswordResetEmail(firebaseAuth(), account.email!), "Check your email for a link to change your password.")}>
              Change password
            </Button>
          )}
          <Confirm
            trigger={<Button variant="soft" className="text-bad" disabled={busy}>Delete account</Button>}
            title="Delete your account?"
            description="Your account and your match history are deleted for good. This can't be undone."
            action="Delete"
            onConfirm={remove}
          />
        </div>

        <p className="mt-10 text-sm text-quiet">
          <Link href="/data" className="link">Where the records come from, and how ratings work</Link>
        </p>
      </div>
    </AppScreen>
  );
}

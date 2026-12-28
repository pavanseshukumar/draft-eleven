"use client";

import { onAuthStateChanged, updateProfile, type User } from "firebase/auth";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Screen, Skeleton } from "@/components/layout/screen";
import { cleanName } from "@/domain/names";
import { accountsConfigured, firebaseAuth } from "@/lib/firebase";
import { sendHistory } from "@/persistence/history";
import { SignIn } from "./sign-in";

export interface Account {
  uid: string;
  name: string;
  email: string | null;
  /** Signs in with a password, not with Google. */
  hasPassword: boolean;
}

const accountOf = (user: User): Account => ({
  uid: user.uid,
  name: cleanName(user.displayName ?? user.email?.split("@")[0] ?? "", "Player"),
  email: user.email,
  hasPassword: user.providerData.some((p) => p.providerId === "password"),
});

const AccountContext = createContext<{ account: Account; rename: (name: string) => Promise<void> } | null>(null);

/** The signed-in player. Only for screens inside `AuthGate`. */
export function useAccount() {
  const value = useContext(AccountContext);
  if (!value) throw new Error("useAccount needs AuthGate above it.");
  return value;
}

/** Everyone signs in before playing. The sign-in screen takes the place of the page, so a party link still leads to its room. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  /** Undefined until Firebase knows. */
  const [account, setAccount] = useState<Account | null | undefined>(undefined);

  useEffect(() => {
    if (!accountsConfigured) return;
    return onAuthStateChanged(firebaseAuth(), (user) => {
      setAccount(user && accountOf(user));
      if (user) sendHistory(user.uid).catch(() => {});
    });
  }, []);

  const value = useMemo(
    () =>
      account && {
        account,
        rename: async (name: string) => {
          const user = firebaseAuth().currentUser!;
          await updateProfile(user, { displayName: cleanName(name, account.name) });
          setAccount(accountOf(user));
        },
      },
    [account],
  );

  if (!accountsConfigured)
    return (
      <Screen top={<span className="text-lg font-semibold">Gully Club</span>} header={<h1 className="text-3xl">Sign-in isn&apos;t set up</h1>}>
        <p className="max-w-prose py-5">
          This copy of Gully Club has no Firebase settings yet. Fill in the values listed in <code>.env.example</code>, then restart it.
        </p>
      </Screen>
    );
  if (account === undefined) return <Skeleton />;
  if (!value) return <SignIn onNamed={() => setAccount(accountOf(firebaseAuth().currentUser!))} />;
  return <AccountContext.Provider key={value.account.uid} value={value}>{children}</AccountContext.Provider>;
}

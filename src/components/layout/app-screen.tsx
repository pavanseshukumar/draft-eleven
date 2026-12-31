"use client";

import { cn } from "cn";
import { CircleUserRound, History, Swords } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { InstallButton } from "./install-button";
import { Dock, Screen, Wordmark } from "./screen";

const TABS = [
  { href: "/", label: "Play", icon: Swords },
  { href: "/history", label: "History", icon: History },
  { href: "/account", label: "Account", icon: CircleUserRound },
];

/** A screen with the app's navigation: tabs at the bottom on phones, links at the top on wider screens. */
export function AppScreen({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  const isCurrent = (href: string) => (href === "/" ? path === "/" || path.startsWith("/play") : path.startsWith(href));
  return (
    <Screen
      top={
        <>
          <Link href="/" className="-mx-2 flex min-h-11 items-center rounded-lg px-2"><Wordmark /></Link>
          <div className="flex items-center gap-2">
            {path === "/" && <InstallButton variant="white" className="h-11 px-4" />}
            <nav aria-label="Main" className="hidden gap-1 md:flex">
              {TABS.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={isCurrent(href) ? "page" : undefined}
                  className={cn("flex h-11 items-center rounded-full px-5 font-medium transition-colors", isCurrent(href) ? "bg-ink text-white" : "hover:bg-white/60")}
                >
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        </>
      }
      header={header}
      dock={
        <div className="sticky bottom-0 z-30 md:hidden">
          <Dock className="py-1.5">
            <nav aria-label="Main" className="grid flex-1 grid-cols-3 gap-1">
              {TABS.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={isCurrent(href) ? "page" : undefined}
                  className={cn(
                    "flex h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-medium transition-colors",
                    isCurrent(href) ? "bg-tint" : "text-quiet hover:bg-mist",
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" /> {label}
                </Link>
              ))}
            </nav>
          </Dock>
        </div>
      }
    >
      {children}
    </Screen>
  );
}

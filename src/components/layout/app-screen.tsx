"use client";

import { cn } from "cn";
import { CircleUserRound, History, Swords } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bar, Screen, Wordmark } from "./screen";

const TABS = [
  { href: "/", label: "Play", icon: Swords },
  { href: "/history", label: "History", icon: History },
  { href: "/account", label: "Account", icon: CircleUserRound },
];

/** A screen with the app's navigation: a bar at the bottom on phones, links at the top on wider screens. */
export function AppScreen({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  const isCurrent = (href: string) => (href === "/" ? path === "/" || path.startsWith("/play") : path.startsWith(href));
  return (
    <Screen
      top={
        <>
          <Link href="/" className="-mx-2 flex min-h-11 items-center rounded-lg px-2"><Wordmark /></Link>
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
        </>
      }
      header={header}
      bar={
        <div className="md:hidden">
          <Bar>
            <nav aria-label="Main" className="grid grid-cols-3 gap-1 p-1.5">
              {TABS.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={isCurrent(href) ? "page" : undefined}
                  className={cn(
                    "flex h-14 flex-col items-center justify-center gap-0.5 rounded-[18px] text-xs font-medium transition-colors",
                    isCurrent(href) ? "bg-bright text-ink" : "text-white hover:bg-white/10",
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" /> {label}
                </Link>
              ))}
            </nav>
          </Bar>
        </div>
      }
    >
      {children}
    </Screen>
  );
}

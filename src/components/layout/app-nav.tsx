"use client";

import { BarChart3, Dices, Home, Medal, Shield, Swords, Trophy } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/utils";

export const NAV = [
  { href: "/", label: "Dashboard", short: "Home", icon: Home },
  { href: "/draft", label: "Draft Room", short: "Draft", icon: Dices },
  { href: "/duel", label: "1v1", short: "1v1", icon: Swords },
  { href: "/xi", label: "My XI", short: "XI", icon: Shield },
  { href: "/campaign", label: "Campaign", short: "Season", icon: Trophy },
  { href: "/stats", label: "Statistics", short: "Stats", icon: BarChart3 },
  { href: "/achievements", label: "Achievements", short: "Awards", icon: Medal },
] as const;

const isActive = (pathname: string | null, href: string) =>
  pathname !== null && (href === "/" ? pathname === "/" : pathname.startsWith(href));

/** Navigation reads the URL, so it streams in; the static shell shows the same links without the active marker. */
export function DesktopNav() {
  return (
    <Suspense fallback={<DesktopLinks pathname={null} />}>
      <DesktopNavActive />
    </Suspense>
  );
}

export function MobileNav() {
  return (
    <Suspense fallback={<MobileLinks pathname={null} />}>
      <MobileNavActive />
    </Suspense>
  );
}

function DesktopNavActive() {
  return <DesktopLinks pathname={usePathname()} />;
}

function MobileNavActive() {
  return <MobileLinks pathname={usePathname()} />;
}

function DesktopLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
      {NAV.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
              active && "text-foreground",
            )}
          >
            {item.label}
            {active && <span className="absolute inset-x-3 -bottom-[13px] h-px bg-gold" />}
          </Link>
        );
      })}
    </nav>
  );
}

function MobileLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-navy/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="grid grid-cols-7">
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[0.65rem] font-medium text-muted-foreground",
                  active && "text-gold",
                )}
              >
                <Icon className="size-5" aria-hidden="true" />
                {item.short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

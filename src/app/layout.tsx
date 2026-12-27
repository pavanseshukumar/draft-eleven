import type { Metadata, Viewport } from "next";
import { Inter, Manrope } from "next/font/google";
import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";
import { GameProvider } from "@/components/game/game-provider";
import { DesktopNav, MobileNav } from "@/components/layout/app-nav";
import { StorageBadge } from "@/components/layout/storage-badge";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getDataset } from "@/server/dataset";
import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap" });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Draft XI — Build your XI from cricket history", template: "%s · Draft XI" },
  description:
    "A cricket team-building strategy game for the IPL, ODIs, Tests and T20 internationals. Roll a team, draft eleven players and see how your XI rates.",
};

export const viewport: Viewport = { themeColor: "#0B1712" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const kind = getDataset().dataset.meta.kind;
  return (
    <html lang="en" className={`dark ${manrope.variable} ${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-gold focus:px-3 focus:py-2 focus:text-navy"
        >
          Skip to content
        </a>
        <GameProvider>
          <TooltipProvider delayDuration={200}>
            {kind === "demo" && (
              <div role="status" className="bg-error/90 px-4 py-1.5 text-center text-xs font-semibold tracking-wide text-ivory">
                DEMO DATA — fictional players and teams for UI development. Not historical IPL records.
              </div>
            )}
            <header className="sticky top-0 z-40 border-b border-border bg-navy/85 backdrop-blur">
              <div className="mx-auto flex h-14 max-w-7xl sm:h-16 items-center justify-between gap-6 px-4 sm:px-6">
                <Link href="/" aria-label="Draft XI home" className="rounded-md">
                  <Wordmark />
                </Link>
                <DesktopNav />
                <StorageBadge />
              </div>
            </header>
            <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-4 pb-[calc(var(--mobile-nav-h)+env(safe-area-inset-bottom)+1.5rem)] sm:px-6 sm:pt-6 lg:pb-16">
              {children}
            </main>
            <footer className="hidden border-t border-border py-6 text-xs text-muted-foreground lg:block">
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6">
                <p>Player and team ratings are derived from historical match statistics.</p>
                <Link href="/data" className="shrink-0 underline-offset-4 hover:text-foreground hover:underline">
                  Data sources & methodology
                </Link>
              </div>
            </footer>
            <MobileNav />
            <Toaster position="top-center" richColors closeButton />
          </TooltipProvider>
        </GameProvider>
      </body>
    </html>
  );
}

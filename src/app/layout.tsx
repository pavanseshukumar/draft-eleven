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
  title: { default: "Draft XI — Build your XI. Conquer the league.", template: "%s · Draft XI" },
  description:
    "A historical IPL team-building strategy game. Roll a franchise and season, draft eleven players, then try to win all fourteen league matches.",
};

export const viewport: Viewport = { themeColor: "#101C25" };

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
              <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6">
                <Link href="/" aria-label="Draft XI home" className="rounded-md">
                  <Wordmark />
                </Link>
                <DesktopNav />
                <StorageBadge />
              </div>
            </header>
            <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-28 sm:px-6 lg:pb-16">
              {children}
            </main>
            <footer className="hidden border-t border-border py-6 text-xs text-muted-foreground lg:block">
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6">
                <p>
                  Match results are game simulations based on historical statistics — not real-world results or predictions.
                </p>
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

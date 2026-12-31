import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import { Toaster } from "sonner";
import { CATCH_INSTALL_PROMPT } from "@/lib/install-script";
import { getDataset } from "@/server/dataset";
import "./globals.css";

const onest = Onest({ variable: "--font-onest", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Gully Club: cricket games to play with friends", template: "%s · Gully Club" },
  description: "Draft an XI, play trump cards or noughts and crosses with real IPL, ODI, Test and T20 records. On one phone or a phone each.",
  appleWebApp: { capable: true, title: "Gully Club", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#dcebfa", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${onest.variable} antialiased`}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: CATCH_INSTALL_PROMPT }} />
        {getDataset().dataset.meta.kind === "demo" && (
          <p role="status" className="bg-bad px-4 py-2 text-center text-xs font-semibold text-white">
            Demo data. These players and teams are made up.
          </p>
        )}
        {children}
        <Toaster
          position="top-center"
          visibleToasts={1}
          toastOptions={{
            unstyled: true,
            classNames: { toast: "flex w-full items-center rounded-2xl bg-ink px-5 py-3.5 font-sans text-sm font-medium text-white shadow-[0_8px_24px_-8px_rgb(0_0_0/0.35)]" },
          }}
        />
      </body>
    </html>
  );
}

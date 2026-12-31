"use client";

import { Download, EllipsisVertical, Share, SquarePlus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { askToInstall, useInstallWay } from "@/lib/install";

const STEPS = {
  ios: [
    { icon: Share, text: "Tap the Share button in your browser. It may be behind the menu." },
    { icon: SquarePlus, text: "Scroll down and choose Add to Home Screen, then tap Add." },
  ],
  android: [
    { icon: EllipsisVertical, text: "Open your browser's menu." },
    { icon: SquarePlus, text: "Choose Install app or Add to Home screen." },
  ],
};

/** Puts the app on the home screen. Not there when it already is, or where the browser can't. */
export function InstallButton({ label = "Install", ...props }: { label?: string } & Pick<React.ComponentProps<typeof Button>, "variant" | "className">) {
  const way = useInstallWay();
  const [open, setOpen] = useState(false);
  if (!way) return null;
  return (
    <>
      <Button {...props} onClick={() => (way === "prompt" ? askToInstall().catch(() => {}) : setOpen(true))}><Download aria-hidden="true" /> {label}</Button>
      {way !== "prompt" && (
        <Sheet open={open} onOpenChange={setOpen} title="Install Gully Club" description="It gets an icon on your home screen and opens full screen, like any other app.">
          <ol className="space-y-4">
            {STEPS[way].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint"><Icon className="size-5" aria-hidden="true" /></span>
                <span>{text}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-sm text-quiet">Can&apos;t find it? Links opened inside another app, such as WhatsApp or Instagram, can&apos;t install. Open this page in {way === "ios" ? "Safari" : "Chrome"} first. You may have to sign in again in the installed app.</p>
        </Sheet>
      )}
    </>
  );
}

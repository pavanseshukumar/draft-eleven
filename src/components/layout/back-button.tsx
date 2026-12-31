"use client";

import { ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";

/** Goes back to the page that led here, as it was left. `fallback` is for a page opened from a link of its own. */
export function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter();
  return (
    <button type="button" className="-ml-2 flex min-h-11 items-center gap-1 rounded-lg pr-2 font-medium" onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}>
      <ChevronLeft className="size-6" aria-hidden="true" /> Back
    </button>
  );
}

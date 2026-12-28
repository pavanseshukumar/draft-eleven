import type { Metadata } from "next";
import { HistoryPage } from "@/components/history/history";

export const metadata: Metadata = { title: "History" };

/** Waits behind the sign-in check in the layout, so Next.js cannot check that it opens instantly. */
export const instant = false;

export default function Page() {
  return <HistoryPage />;
}

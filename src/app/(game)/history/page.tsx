import type { Metadata } from "next";
import { HistoryPage } from "@/components/history/history";

export const metadata: Metadata = { title: "History" };

export default function Page() {
  return <HistoryPage />;
}

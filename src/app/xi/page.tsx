import type { Metadata } from "next";
import { XIView } from "@/components/xi/xi-view";

export const metadata: Metadata = { title: "My XI" };

export default function XIPage() {
  return <XIView />;
}

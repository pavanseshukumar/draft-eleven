import type { Metadata } from "next";
import { VersusHub } from "@/components/versus/versus-hub";

export const metadata: Metadata = { title: "Versus" };

export default function VersusPage() {
  return <VersusHub />;
}

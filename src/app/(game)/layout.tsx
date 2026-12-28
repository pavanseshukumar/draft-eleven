import { AuthGate } from "@/components/auth/auth-provider";

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return <AuthGate>{children}</AuthGate>;
}

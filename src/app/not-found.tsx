import Link from "next/link";
import { Screen, Wordmark } from "@/components/layout/screen";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <Screen top={<Wordmark />} header={<h1 className="text-3xl">There&apos;s nothing at this address</h1>}>
      <p className="max-w-prose pt-5 pb-6">Check the link, or pick a game to play.</p>
      <Button asChild><Link href="/">Play something</Link></Button>
    </Screen>
  );
}

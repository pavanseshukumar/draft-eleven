import Link from "next/link";
import { EmptyState } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <EmptyState
      title="Page not found"
      action={
        <Button asChild>
          <Link href="/">Back to the dashboard</Link>
        </Button>
      }
    >
      That page is outside the boundary rope.
    </EmptyState>
  );
}

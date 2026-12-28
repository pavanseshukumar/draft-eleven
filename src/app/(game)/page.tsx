import { Home } from "@/components/play/home";
import { availableFormats } from "@/server/dataset";

/** Waits behind the sign-in check in the layout, so Next.js cannot check that it opens instantly. */
export const instant = false;

export default function Page() {
  return <Home formats={availableFormats()} />;
}

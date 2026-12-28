import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/layout/screen";
import { PartyRoomPage } from "@/components/party/room";
import { rollOptions } from "@/server/dataset";

export const metadata: Metadata = { title: "Party room", robots: { index: false } };

/** Waits behind the sign-in check in the layout, so Next.js cannot check that it opens instantly. */
export const instant = false;

export default function Page({ params }: PageProps<"/party/[code]">) {
  return <Suspense fallback={<Skeleton />}>{params.then(({ code }) => <PartyRoomPage code={code} options={rollOptions()} />)}</Suspense>;
}

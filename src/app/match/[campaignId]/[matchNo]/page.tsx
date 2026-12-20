import type { Metadata } from "next";
import { Suspense } from "react";
import { MatchCentre } from "@/components/match/match-centre";
import { PageSkeleton } from "@/components/shared/loading";

export const metadata: Metadata = { title: "Match Centre" };

type Params = Promise<{ campaignId: string; matchNo: string }>;

async function MatchFromParams({ params }: { params: Params }) {
  const { campaignId, matchNo } = await params;
  return <MatchCentre campaignId={campaignId} matchNo={Number(matchNo)} />;
}

export default function MatchPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MatchFromParams params={params} />
    </Suspense>
  );
}

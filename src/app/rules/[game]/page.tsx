import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackButton } from "@/components/layout/back-button";
import { Screen } from "@/components/layout/screen";
import { GameArt, gameSide } from "@/components/play/game-art";
import { partyRules, RULES_OF } from "@/components/play/rules";
import { GAME_IDS, GAMES, playersLabel, type GameId } from "@/domain/match/match";

export const generateStaticParams = () => GAME_IDS.map((game) => ({ game }));

const gameOf = async (params: PageProps<"/rules/[game]">["params"]): Promise<GameId> => {
  const { game } = await params;
  return GAME_IDS.find((id) => id === game) ?? notFound();
};

export async function generateMetadata({ params }: PageProps<"/rules/[game]">): Promise<Metadata> {
  return { title: `How to play ${GAMES[await gameOf(params)].name}` };
}

/** How one game works. Open to anyone, so the link can be sent to friends who haven't signed in. */
export default async function RulesPage({ params }: PageProps<"/rules/[game]">) {
  const game = await gameOf(params);
  const { name, pitch, partyOnly } = GAMES[game];
  const party = partyRules(game);
  return (
    <Screen
      side={gameSide(game)}
      pinned
      top={<BackButton fallback={`/play/${game}`} />}
      header={
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="font-medium">How to play</p>
            <h1 className="text-3xl">{name}</h1>
            <p className="mt-1.5 max-w-prose">{pitch}</p>
            <p className="mt-1.5 text-sm font-medium">{playersLabel(GAMES[game])}, {partyOnly ? "a phone each" : "a phone each or one to share"}</p>
          </div>
          <GameArt game={game} className="size-18 md:size-24" />
        </div>
      }
    >
      <ol className="max-w-prose space-y-4 pt-3">
        {RULES_OF[game].map((rule, i) => (
          <li key={rule} className="flex gap-3.5">
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-tint text-sm font-semibold">{i + 1}</span>
            <span className="min-w-0 pt-1">{rule}</span>
          </li>
        ))}
      </ol>
      {party.length > 0 && (
        <section className="mt-8 max-w-prose">
          <h2 className="mb-2 text-xl">When everyone has a phone</h2>
          <ul className="space-y-2.5">{party.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        </section>
      )}
    </Screen>
  );
}

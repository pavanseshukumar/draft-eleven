import type { InningsResult } from "@/domain/simulation/types";
import { economy, num, oversFromBalls, strikeRate } from "@/lib/format";

export function InningsScorecard({ innings, title, color }: { innings: InningsResult; title: string; color: string }) {
  const batted = innings.batting.filter((b) => b.batted);
  const dnb = innings.batting.filter((b) => !b.batted);
  const ex = innings.extras;
  const extras = ex.wides + ex.noballs + ex.byes + ex.legbyes;
  return (
    <section aria-label={`${title} innings`} className="surface overflow-hidden" style={{ boxShadow: `inset 0 3px 0 0 ${color}` }}>
      <header className="flex items-baseline justify-between border-b border-border px-4 py-3">
        <h3 className="font-heading font-bold">{title}</h3>
        <p className="tnum font-heading text-xl font-extrabold">
          {innings.runs}/{innings.wickets}{" "}
          <span className="text-sm font-medium text-muted-foreground">({oversFromBalls(innings.balls)} ov)</span>
        </p>
      </header>
      <div className="overflow-x-auto">
        <table className="tnum w-full text-sm">
          <caption className="sr-only">{title} batting</caption>
          <thead>
            <tr className="text-left text-[0.68rem] tracking-wider text-muted-foreground uppercase">
              <th scope="col" className="px-4 py-2 font-medium">Batter</th>
              <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Dismissal</span></th>
              <th scope="col" className="px-2 py-2 text-right font-medium">R</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">B</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">4s</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">6s</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">SR</th>
            </tr>
          </thead>
          <tbody>
            {batted.map((b) => (
              <tr key={b.playerId} className="border-t border-border">
                <th scope="row" className="px-4 py-1.5 text-left font-semibold">{b.name}</th>
                <td className="px-2 text-xs text-muted-foreground">{b.dismissal ? b.dismissal.text : "not out"}</td>
                <td className="px-2 text-right font-semibold">{b.runs}</td>
                <td className="px-2 text-right">{b.balls}</td>
                <td className="px-2 text-right">{b.fours}</td>
                <td className="px-2 text-right">{b.sixes}</td>
                <td className="px-4 text-right">{num(strikeRate(b.runs, b.balls), 1)}</td>
              </tr>
            ))}
            <tr className="border-t border-border text-xs text-muted-foreground">
              <th scope="row" className="px-4 py-1.5 text-left font-medium">Extras</th>
              <td className="px-2" colSpan={6}>
                {extras} (w {ex.wides}, nb {ex.noballs}, b {ex.byes}, lb {ex.legbyes})
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {dnb.length > 0 && (
        <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
          <span className="font-medium">Did not bat:</span> {dnb.map((b) => b.name).join(", ")}
        </p>
      )}
      {innings.fallOfWickets.length > 0 && (
        <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
          <span className="font-medium">Fall of wickets:</span>{" "}
          {innings.fallOfWickets.map((w) => `${w.runs}-${w.wicket} (${w.name}, ${w.over})`).join(" · ")}
        </p>
      )}
      <div className="overflow-x-auto border-t border-border">
        <table className="tnum w-full text-sm">
          <caption className="sr-only">Bowling against {title}</caption>
          <thead>
            <tr className="text-left text-[0.68rem] tracking-wider text-muted-foreground uppercase">
              <th scope="col" className="px-4 py-2 font-medium">Bowler</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">O</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">M</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">R</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">W</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">Dots</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Econ</th>
            </tr>
          </thead>
          <tbody>
            {innings.bowling.map((b) => (
              <tr key={b.playerId} className="border-t border-border">
                <th scope="row" className="px-4 py-1.5 text-left font-semibold">{b.name}</th>
                <td className="px-2 text-right">{oversFromBalls(b.balls)}</td>
                <td className="px-2 text-right">{b.maidens}</td>
                <td className="px-2 text-right">{b.runs}</td>
                <td className="px-2 text-right font-semibold">{b.wickets}</td>
                <td className="px-2 text-right">{b.dots}</td>
                <td className="px-4 text-right">{num(economy(b.runs, b.balls), 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

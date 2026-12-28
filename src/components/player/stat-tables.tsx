import type { StatLine } from "@/domain/types";
import { highScore, num } from "@/lib/format";

export function BattingTable({ rows }: { rows: { label: string; line: StatLine }[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="tnum w-full text-sm">
        <caption className="sr-only">Batting statistics</caption>
        <thead>
          <tr className="text-left text-[0.7rem] tracking-wider text-muted-foreground uppercase">
            <th scope="col" className="py-1.5 pr-3 font-medium"> </th>
            {["M", "Inns", "Runs", "Avg", "SR", "HS", "4s", "6s", "50", "100"].map((h) => (
              <th key={h} scope="col" className="px-2 py-1.5 text-right font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, line }) => (
            <tr key={label} className="border-t border-border">
              <th scope="row" className="py-1.5 pr-3 text-left font-medium text-muted-foreground">{label}</th>
              <td className="px-2 text-right">{line.matches}</td>
              <td className="px-2 text-right">{num(line.bat.inns)}</td>
              <td className="px-2 text-right font-semibold">{num(line.bat.runs)}</td>
              <td className="px-2 text-right">{num(line.bat.avg, 2)}</td>
              <td className="px-2 text-right">{num(line.bat.sr, 1)}</td>
              <td className="px-2 text-right">{highScore(line.bat.hs, line.bat.hsNo)}</td>
              <td className="px-2 text-right">{num(line.bat.fours)}</td>
              <td className="px-2 text-right">{num(line.bat.sixes)}</td>
              <td className="px-2 text-right">{line.bat.fifties}</td>
              <td className="px-2 text-right">{line.bat.hundreds}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BowlingTable({ rows }: { rows: { label: string; line: StatLine }[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="tnum w-full text-sm">
        <caption className="sr-only">Bowling and fielding statistics</caption>
        <thead>
          <tr className="text-left text-[0.7rem] tracking-wider text-muted-foreground uppercase">
            <th scope="col" className="py-1.5 pr-3 font-medium"> </th>
            {["Overs", "Wkts", "Avg", "Econ", "SR", "Best", "Mdns", "Ct", "St"].map((h) => (
              <th key={h} scope="col" className="px-2 py-1.5 text-right font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, line }) => (
            <tr key={label} className="border-t border-border">
              <th scope="row" className="py-1.5 pr-3 text-left font-medium text-muted-foreground">{label}</th>
              <td className="px-2 text-right">{line.bowl.balls ? line.bowl.overs : "—"}</td>
              <td className="px-2 text-right font-semibold">{line.bowl.balls ? line.bowl.wkts : "—"}</td>
              <td className="px-2 text-right">{num(line.bowl.avg, 2)}</td>
              <td className="px-2 text-right">{num(line.bowl.econ, 2)}</td>
              <td className="px-2 text-right">{num(line.bowl.sr, 1)}</td>
              <td className="px-2 text-right">{line.bowl.best ?? "—"}</td>
              <td className="px-2 text-right">{line.bowl.balls ? num(line.bowl.maidens) : "—"}</td>
              <td className="px-2 text-right">{line.fld.ct}</td>
              <td className="px-2 text-right">{line.fld.st}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

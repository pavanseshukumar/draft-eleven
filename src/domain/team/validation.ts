import { FORMATS, formatOf, type Format } from "../config/formats";
import { POSITIONS, RULES, type PositionDef } from "../config/game-config";
import { checkRequirement, roleProfile } from "../eligibility/eligibility";
import type { DraftSelection } from "../draft/draft";

export interface ValidationCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface TeamValidation {
  valid: boolean;
  checks: ValidationCheck[];
  overseas: number;
  uncapped: number;
  bowlingOptions: number;
  wicketkeepers: number;
}

export function validateTeam(
  selections: DraftSelection[],
  positions: PositionDef[] = POSITIONS,
  format: Format = formatOf(selections[0]?.player).id,
): TeamValidation {
  const { maxOverseas, maxPerTeam } = FORMATS[format];
  const perTeam = new Map<string, number>();
  for (const { player } of selections) perTeam.set(player.season.teamName, (perTeam.get(player.season.teamName) ?? 0) + 1);
  const [topTeam, topCount] = [...perTeam].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  const overseas = selections.filter((s) => s.player.player.overseas === "overseas").length;
  const uncapped = selections.filter((s) => s.player.player.overseas === "uncapped").length;
  const bowlingOptions = selections.filter((s) => roleProfile(s.player).isBowlingOption).length;
  const wicketkeepers = selections.filter((s) => s.player.player.wicketkeeper).length;
  const playerIds = selections.map((s) => s.player.player.id);
  const positionIds = selections.map((s) => s.positionId);
  const ineligible = selections.filter((s) => {
    const pos = positions.find((p) => p.id === s.positionId);
    return !pos || !checkRequirement(s.player, pos.requirement).met;
  });

  const checks: ValidationCheck[] = [
    {
      id: "size",
      label: `Exactly ${RULES.squadSize} players`,
      ok: selections.length === RULES.squadSize,
      detail: `${selections.length} of ${RULES.squadSize} selected`,
    },
    {
      id: "positions",
      label: "Every position filled once",
      ok: new Set(positionIds).size === positionIds.length && positions.every((p) => positionIds.includes(p.id)),
      detail: `${new Set(positionIds).size} of ${positions.length} positions filled`,
    },
    {
      id: "unique",
      label: "No player selected twice",
      ok: new Set(playerIds).size === playerIds.length,
      detail: new Set(playerIds).size === playerIds.length ? "All players unique" : "Duplicate player found",
    },
    {
      id: "eligibility",
      label: "Every player eligible for their position",
      ok: ineligible.length === 0,
      detail: ineligible.length ? `${ineligible.length} ineligible assignment(s)` : "All assignments valid",
    },
    ...(maxOverseas === null
      ? []
      : [
          {
            id: "overseas",
            label: `Maximum ${maxOverseas} overseas players`,
            ok: overseas <= maxOverseas,
            detail: `${overseas} overseas${uncapped ? ` · ${uncapped} uncapped (nationality unverified)` : ""}`,
          },
        ]),
    ...(maxPerTeam === null
      ? []
      : [
          {
            id: "per-team",
            label: `Maximum ${maxPerTeam} players from one country`,
            ok: topCount <= maxPerTeam,
            detail: topCount ? `Most from one country: ${topCount} (${topTeam})` : "Nobody picked yet",
          },
        ]),
    {
      id: "keeper",
      label: `At least ${RULES.minWicketkeepers} wicketkeeper`,
      ok: wicketkeepers >= RULES.minWicketkeepers,
      detail: `${wicketkeepers} wicketkeeper${wicketkeepers === 1 ? "" : "s"}`,
    },
    {
      id: "bowling",
      label: `At least ${RULES.minBowlingOptions} genuine bowling options`,
      ok: bowlingOptions >= RULES.minBowlingOptions,
      detail: `${bowlingOptions} bowling option${bowlingOptions === 1 ? "" : "s"}`,
    },
  ];
  return { valid: checks.every((c) => c.ok), checks, overseas, uncapped, bowlingOptions, wicketkeepers };
}

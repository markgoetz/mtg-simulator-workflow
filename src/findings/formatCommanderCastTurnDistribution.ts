import type { CommanderCastTurnDistribution } from "./commanderCastTurnDistribution.js";

const cell = (text: string) => text.replace(/\|/g, "\\|");
const row = (cells: string[]) => `| ${cells.map(cell).join(" | ")} |`;
const share = ({ games, total }: { games: number; total: number }) =>
  `${games} (${Math.round((100 * games) / total)}%)`;

/**
 * Formats the commander cast turn distribution as a Markdown table: one row per commander, one column per turn up to
 * the Horizon and one for the Games it was not cast, each giving the number of Games and their share.
 */
export default function formatCommanderCastTurnDistribution(distribution: CommanderCastTurnDistribution[]): string {
  const turns = distribution[0]?.castOnTurn.map(({ turn }) => `Turn ${turn}`) ?? [];
  const header = ["Commander", ...turns, "Not cast"];
  const rows = distribution.map(({ commander, games, castOnTurn, notCast }) => [
    commander,
    ...castOnTurn.map((t) => share({ games: t.games, total: games })),
    share({ games: notCast, total: games }),
  ]);
  return [row(header), row(header.map(() => "---")), ...rows.map(row)].join("\n");
}

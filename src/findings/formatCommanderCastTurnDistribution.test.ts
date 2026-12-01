import { describe, expect, it } from "vitest";
import formatCommanderCastTurnDistribution from "./formatCommanderCastTurnDistribution.js";

describe("formatCommanderCastTurnDistribution", () => {
  it("formats a Markdown table with a column per turn and one for not cast, giving counts and percentages", () => {
    const table = formatCommanderCastTurnDistribution([
      {
        commander: "Marwyn, the Nurturer",
        games: 4,
        castOnTurn: [
          { turn: 1, games: 0 },
          { turn: 2, games: 2 },
          { turn: 3, games: 1 },
        ],
        notCast: 1,
      },
    ]);

    expect(table.split("\n")).toEqual([
      "| Commander | Turn 1 | Turn 2 | Turn 3 | Not cast |",
      "| --- | --- | --- | --- | --- |",
      "| Marwyn, the Nurturer | 0 (0%) | 2 (50%) | 1 (25%) | 1 (25%) |",
    ]);
  });

  it("gives each partner commander its own row and rounds percentages to whole numbers", () => {
    const table = formatCommanderCastTurnDistribution([
      { commander: "Thrasios, Triton Hero", games: 3, castOnTurn: [{ turn: 1, games: 1 }], notCast: 2 },
      { commander: "Tymna the Weaver", games: 3, castOnTurn: [{ turn: 1, games: 0 }], notCast: 3 },
    ]);

    expect(table.split("\n").slice(2)).toEqual([
      "| Thrasios, Triton Hero | 1 (33%) | 2 (67%) |",
      "| Tymna the Weaver | 0 (0%) | 3 (100%) |",
    ]);
  });
});

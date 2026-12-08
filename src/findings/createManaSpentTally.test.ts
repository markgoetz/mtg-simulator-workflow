import { describe, expect, it } from "vitest";
import type { GameLog, GameLogEvent } from "../gameLog/index.js";
import createManaSpentTally from "./createManaSpentTally.js";

/** A Game log that spends one mana on each listed turn. */
function gameLog({ gameNumber = 1, horizon = 3, spentOn = [] as number[] } = {}): GameLog {
  const setup = { type: "setup", turn: 0, commanders: ["Marwyn"], seed: 1, gameNumber, horizon } as const;
  const events = spentOn.map((turn) => ({ type: "mana-spent", turn, source: "Forest", mana: "G" }) as const);
  return { events: [setup, ...events].map((event, seq) => ({ ...event, seq }) as GameLogEvent) };
}

describe("createManaSpentTally", () => {
  it("counts the mana spent on each turn by itself, 0 for a turn with none", () => {
    const tally = createManaSpentTally();
    tally.add(gameLog({ spentOn: [1, 3, 3, 3] }));

    expect(tally.distribution().turns.map(({ turn, p50 }) => [turn, p50])).toEqual([
      [1, 1],
      [2, 0],
      [3, 3],
    ]);
  });

  it("summarises each turn across Games", () => {
    const tally = createManaSpentTally();
    tally.add(gameLog({ gameNumber: 1, horizon: 1, spentOn: [1] }));
    tally.add(gameLog({ gameNumber: 2, horizon: 1, spentOn: [1, 1, 1] }));
    tally.add(gameLog({ gameNumber: 3, horizon: 1, spentOn: [1, 1] }));

    expect(tally.distribution()).toEqual({
      games: 3,
      turns: [{ turn: 1, min: 1, p10: 1, p25: 1, p50: 2, p75: 3, p90: 3, max: 3, mean: 2 }],
    });
  });
});

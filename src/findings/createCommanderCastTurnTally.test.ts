import { describe, expect, it } from "vitest";
import type { GameLog, GameLogEvent } from "../gameLog/index.js";
import createCommanderCastTurnTally from "./createCommanderCastTurnTally.js";

const MARWYN = "Marwyn, the Nurturer";

/** A Game log whose commanders are cast from the command zone on the given turns. */
function gameLog(gameNumber: number, horizon: number, commanders: string[], casts: [string, number][]): GameLog {
  const events: GameLogEvent[] = [
    { seq: 0, type: "setup", turn: 0, commanders, seed: gameNumber, gameNumber, horizon },
    ...casts.map(([card, turn], i): GameLogEvent => ({
      seq: i + 1,
      type: "cast",
      turn,
      card,
      manaCost: "{2}{G}",
      manaValue: 3,
      cardTypes: ["Creature"],
      destination: "battlefield",
      from: "command-zone",
      commanderTax: 0,
    })),
  ];
  return { events };
}

describe("createCommanderCastTurnTally", () => {
  it("counts the Game logs it is given one at a time, giving the distribution so far", () => {
    const tally = createCommanderCastTurnTally();

    tally.add(gameLog(1, 2, [MARWYN], [[MARWYN, 2]]));
    expect(tally.distribution()).toEqual([
      {
        commander: MARWYN,
        games: 1,
        castOnTurn: [
          { turn: 1, games: 0 },
          { turn: 2, games: 1 },
        ],
        notCast: 0,
      },
    ]);

    tally.add(gameLog(2, 2, [MARWYN], []));
    expect(tally.distribution()).toEqual([
      {
        commander: MARWYN,
        games: 2,
        castOnTurn: [
          { turn: 1, games: 0 },
          { turn: 2, games: 1 },
        ],
        notCast: 1,
      },
    ]);
  });

  it("fails clearly when asked for a distribution before any Game log", () => {
    expect(() => createCommanderCastTurnTally().distribution()).toThrow("There are no Game logs to summarise");
  });

  it("refuses a Game log played to a different Horizon as soon as it is added", () => {
    const tally = createCommanderCastTurnTally();
    tally.add(gameLog(1, 3, [MARWYN], []));

    expect(() => tally.add(gameLog(2, 4, [MARWYN], []))).toThrow(
      "Game 2 was played to a Horizon of 4, but Game 1 to a Horizon of 3",
    );
  });

  it("refuses a Game log with a commander cast after its Horizon", () => {
    const tally = createCommanderCastTurnTally();

    expect(() => tally.add(gameLog(4, 2, [MARWYN], [[MARWYN, 3]]))).toThrow(
      "Game 4 has Marwyn, the Nurturer first cast on turn 3, outside its Horizon of 2",
    );
  });

  it("refuses a Game log with different commanders as soon as it is added", () => {
    const tally = createCommanderCastTurnTally();
    tally.add(gameLog(1, 3, [MARWYN], []));

    expect(() => tally.add(gameLog(2, 3, ["Tymna the Weaver"], []))).toThrow(
      "Game 2 has the commanders Tymna the Weaver, but Game 1 has Marwyn, the Nurturer",
    );
  });
});

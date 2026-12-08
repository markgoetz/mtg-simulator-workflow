import { describe, expect, it } from "vitest";
import type { GameLog, GameLogEvent } from "../gameLog/index.js";
import commanderCastTurnDistribution from "./commanderCastTurnDistribution.js";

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

describe("commanderCastTurnDistribution", () => {
  it("counts, for each turn to the Horizon, the Games in which the commander was first cast that turn", () => {
    const logs = [
      gameLog(1, 3, [MARWYN], [[MARWYN, 2]]),
      gameLog(2, 3, [MARWYN], [[MARWYN, 2]]),
      gameLog(3, 3, [MARWYN], [[MARWYN, 3]]),
      gameLog(4, 3, [MARWYN], []),
    ];

    expect(commanderCastTurnDistribution(logs)).toEqual([
      {
        commander: MARWYN,
        games: 4,
        castOnTurn: [
          { turn: 1, games: 0 },
          { turn: 2, games: 2 },
          { turn: 3, games: 1 },
        ],
        notCast: 1,
      },
    ]);
  });

  it("counts only the first cast of a Game", () => {
    const logs = [
      gameLog(
        1,
        2,
        [MARWYN],
        [
          [MARWYN, 1],
          [MARWYN, 2],
        ],
      ),
    ];

    expect(commanderCastTurnDistribution(logs)[0]).toMatchObject({
      castOnTurn: [
        { turn: 1, games: 1 },
        { turn: 2, games: 0 },
      ],
      notCast: 0,
    });
  });

  it("gives each partner commander its own distribution, in setup order", () => {
    const partners = ["Thrasios, Triton Hero", "Tymna the Weaver"];
    const logs = [gameLog(1, 1, partners, [["Tymna the Weaver", 1]]), gameLog(2, 1, partners, [])];

    expect(commanderCastTurnDistribution(logs)).toEqual([
      { commander: "Thrasios, Triton Hero", games: 2, castOnTurn: [{ turn: 1, games: 0 }], notCast: 2 },
      { commander: "Tymna the Weaver", games: 2, castOnTurn: [{ turn: 1, games: 1 }], notCast: 1 },
    ]);
  });

  it("fails clearly when there are no Game logs", () => {
    expect(() => commanderCastTurnDistribution([])).toThrow("There are no Game logs to summarise");
  });

  it("fails clearly when the Game logs were played to different Horizons", () => {
    const logs = [gameLog(1, 3, [MARWYN], []), gameLog(2, 4, [MARWYN], [])];

    expect(() => commanderCastTurnDistribution(logs)).toThrow(
      "Game 2 was played to a Horizon of 4, but Game 1 to a Horizon of 3",
    );
  });

  it("fails clearly when the Game logs have different commanders", () => {
    const logs = [gameLog(1, 3, [MARWYN], []), gameLog(2, 3, ["Tymna the Weaver"], [])];

    expect(() => commanderCastTurnDistribution(logs)).toThrow(
      "Game 2 has the commanders Tymna the Weaver, but Game 1 has Marwyn, the Nurturer",
    );
  });
});

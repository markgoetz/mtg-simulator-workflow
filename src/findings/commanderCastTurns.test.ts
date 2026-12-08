import { describe, expect, it } from "vitest";
import type { GameLog, GameLogEvent } from "../gameLog/index.js";
import commanderCastTurns from "./commanderCastTurns.js";

const castFromCommandZone = (seq: number, turn: number, card: string): GameLogEvent => ({
  seq,
  type: "cast",
  turn,
  card,
  manaCost: "{2}{G}",
  manaValue: 3,
  cardTypes: ["Creature"],
  destination: "battlefield",
  from: "command-zone",
  commanderTax: 0,
});

const logOf = (commanders: string[], ...rest: GameLogEvent[]): GameLog => ({
  events: [{ seq: 0, type: "setup", turn: 0, commanders, seed: 1, gameNumber: 1, horizon: 6 }, ...rest],
});

describe("commanderCastTurns", () => {
  it("gives the turn a commander was first cast from the command zone", () => {
    const log = logOf(
      ["Marwyn, the Nurturer"],
      castFromCommandZone(1, 3, "Marwyn, the Nurturer"),
      castFromCommandZone(2, 5, "Marwyn, the Nurturer"),
    );

    expect(commanderCastTurns(log)).toEqual([{ commander: "Marwyn, the Nurturer", turn: 3 }]);
  });

  it("says a commander was not cast when it never left the command zone", () => {
    const log = logOf(["Marwyn, the Nurturer"], {
      seq: 1,
      type: "cast",
      turn: 2,
      card: "Birds of Paradise",
      manaCost: "{G}",
      manaValue: 1,
      cardTypes: ["Creature"],
      destination: "battlefield",
      from: "hand",
    });

    expect(commanderCastTurns(log)).toEqual([{ commander: "Marwyn, the Nurturer", turn: undefined }]);
  });

  it("gives each partner commander its own turn, in setup order", () => {
    const log = logOf(["Thrasios, Triton Hero", "Tymna the Weaver"], castFromCommandZone(1, 2, "Tymna the Weaver"));

    expect(commanderCastTurns(log)).toEqual([
      { commander: "Thrasios, Triton Hero", turn: undefined },
      { commander: "Tymna the Weaver", turn: 2 },
    ]);
  });

  it("fails clearly on a Game log with no setup event", () => {
    expect(() => commanderCastTurns({ events: [] })).toThrow("The Game log has no setup event naming its commanders");
  });
});

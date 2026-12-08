import { describe, expect, it } from "vitest";
import type { GameLog, GameLogEvent } from "../gameLog/index.js";
import createLandCountTally from "./createLandCountTally.js";

type Land = { turn: number; from?: "library" | "hand" };

/** A Game log with a land played on each given turn, or put onto the battlefield from where `from` says. */
function gameLog({ gameNumber = 1, horizon = 3, lands = [] as Land[] } = {}): GameLog {
  const setup = { type: "setup", turn: 0, commanders: ["Marwyn"], seed: 1, gameNumber, horizon } as const;
  const events = lands.map(({ turn, from }) =>
    from === undefined
      ? ({ type: "play-land", turn, card: "Forest", tapped: false } as const)
      : ({ type: "put-onto-battlefield", turn, card: "Forest", cardTypes: ["Land"], from, tapped: true } as const),
  );
  return { events: [setup, ...events].map((event, seq) => ({ ...event, seq }) as GameLogEvent) };
}

const every = (turn: number, value: number) => ({
  turn,
  min: value,
  p10: value,
  p25: value,
  p50: value,
  p75: value,
  p90: value,
  max: value,
  mean: value,
});

describe("createLandCountTally", () => {
  it("counts the lands that have entered by the end of each turn, played or put onto the battlefield", () => {
    const tally = createLandCountTally();
    tally.add(gameLog({ lands: [{ turn: 1 }, { turn: 2 }, { turn: 2, from: "library" }, { turn: 2, from: "hand" }] }));

    expect(tally.distribution()).toEqual({ games: 1, turns: [every(1, 1), every(2, 4), every(3, 4)] });
  });

  it("summarises each turn across Games, counting a Game with no land as 0", () => {
    const tally = createLandCountTally();
    tally.add(gameLog({ gameNumber: 1, horizon: 2, lands: [{ turn: 1 }, { turn: 2 }] }));
    tally.add(gameLog({ gameNumber: 2, horizon: 2 }));

    expect(tally.distribution()).toEqual({
      games: 2,
      turns: [
        { turn: 1, min: 0, p10: 0, p25: 0, p50: 0, p75: 1, p90: 1, max: 1, mean: 0.5 },
        { turn: 2, min: 0, p10: 0, p25: 0, p50: 0, p75: 2, p90: 2, max: 2, mean: 1 },
      ],
    });
  });

  it("does not count a card put onto the battlefield that is not a land", () => {
    const tally = createLandCountTally();
    const log = gameLog({ horizon: 1 });
    log.events.push({
      seq: 1,
      type: "put-onto-battlefield",
      turn: 1,
      card: "Llanowar Elves",
      cardTypes: ["Creature"],
      from: "hand",
      tapped: false,
    });
    tally.add(log);

    expect(tally.distribution().turns).toEqual([every(1, 0)]);
  });

  it("fails clearly when asked for a distribution before any Game log", () => {
    expect(() => createLandCountTally().distribution()).toThrow("There are no Game logs to summarise");
  });

  it("refuses a Game log played to a different Horizon", () => {
    const tally = createLandCountTally();
    tally.add(gameLog({ gameNumber: 1, horizon: 3 }));

    expect(() => tally.add(gameLog({ gameNumber: 2, horizon: 4 }))).toThrow(
      "Game 2 was played to a Horizon of 4, but Game 1 to a Horizon of 3",
    );
  });

  it("refuses a Game log with a land after its Horizon, without counting any of that Game", () => {
    const tally = createLandCountTally();
    tally.add(gameLog({ gameNumber: 1, horizon: 1 }));

    expect(() => tally.add(gameLog({ gameNumber: 4, horizon: 1, lands: [{ turn: 1 }, { turn: 2 }] }))).toThrow(
      "Game 4 has a play-land event on turn 2, outside its Horizon of 1",
    );
    expect(tally.distribution()).toEqual({ games: 1, turns: [every(1, 0)] });
  });
});

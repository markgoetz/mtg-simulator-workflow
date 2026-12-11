import { describe, expect, it } from "vitest";
import type { CardType } from "../cardData/index.js";
import type { GameLog, GameLogEvent } from "../gameLog/index.js";
import createCreatureSpellTally from "./createCreatureSpellTally.js";
import createInstantOrSorcerySpellTally from "./createInstantOrSorcerySpellTally.js";
import createOtherPermanentSpellTally from "./createOtherPermanentSpellTally.js";

type Cast = { turn: number; cardTypes: CardType[]; from?: "hand" | "command-zone" };

/** A Game log with a spell cast on each given turn. */
function gameLog({ gameNumber = 1, horizon = 3, casts = [] as Cast[] } = {}): GameLog {
  const setup = { type: "setup", turn: 0, commanders: ["Marwyn"], seed: 1, gameNumber, horizon } as const;
  const events = casts.map(({ turn, cardTypes, from = "hand" }) => ({
    type: "cast",
    turn,
    card: "Card",
    manaCost: "{1}",
    manaValue: 1,
    cardTypes,
    destination: "battlefield",
    ...(from === "hand" ? { from } : { from, commanderTax: 0 }),
  }));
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

const casts: Cast[] = [
  { turn: 1, cardTypes: ["Creature"] },
  { turn: 1, cardTypes: ["Artifact", "Creature"] },
  { turn: 2, cardTypes: ["Enchantment", "Creature"] },
  { turn: 2, cardTypes: ["Artifact"] },
  { turn: 2, cardTypes: ["Enchantment"] },
  { turn: 2, cardTypes: ["Planeswalker"] },
  { turn: 2, cardTypes: ["Battle"] },
  { turn: 3, cardTypes: ["Instant"] },
  { turn: 3, cardTypes: ["Sorcery"] },
  { turn: 3, cardTypes: ["Kindred", "Sorcery"] },
];

describe("spell tallies", () => {
  it("count artifact and enchantment creatures as creatures only", () => {
    const tally = createCreatureSpellTally();
    tally.add(gameLog({ casts }));
    expect(tally.distribution()).toEqual({ games: 1, turns: [every(1, 2), every(2, 3), every(3, 3)] });
  });

  it("count artifacts, enchantments, planeswalkers and battles as other permanents", () => {
    const tally = createOtherPermanentSpellTally();
    tally.add(gameLog({ casts }));
    expect(tally.distribution()).toEqual({ games: 1, turns: [every(1, 0), every(2, 4), every(3, 4)] });
  });

  it("count instants and sorceries together", () => {
    const tally = createInstantOrSorcerySpellTally();
    tally.add(gameLog({ casts }));
    expect(tally.distribution()).toEqual({ games: 1, turns: [every(1, 0), every(2, 0), every(3, 3)] });
  });

  it("count a commander cast from the command zone", () => {
    const tally = createCreatureSpellTally();
    tally.add(gameLog({ horizon: 1, casts: [{ turn: 1, cardTypes: ["Creature"], from: "command-zone" }] }));
    expect(tally.distribution().turns).toEqual([every(1, 1)]);
  });

  it("do not count lands put onto the battlefield", () => {
    const log = gameLog({ horizon: 1 });
    log.events.push({
      type: "put-onto-battlefield",
      turn: 1,
      card: "Forest",
      cardTypes: ["Land"],
      from: "hand",
      tapped: false,
      seq: 1,
    });
    const tally = createOtherPermanentSpellTally();
    tally.add(log);
    expect(tally.distribution().turns).toEqual([every(1, 0)]);
  });

  it("summarise each turn across Games, counting a Game with no spell as 0", () => {
    const tally = createCreatureSpellTally();
    tally.add(gameLog({ gameNumber: 1, horizon: 1, casts: [{ turn: 1, cardTypes: ["Creature"] }] }));
    tally.add(gameLog({ gameNumber: 2, horizon: 1 }));
    expect(tally.distribution()).toEqual({
      games: 2,
      turns: [{ turn: 1, min: 0, p10: 0, p25: 0, p50: 0, p75: 1, p90: 1, max: 1, mean: 0.5 }],
    });
  });
});

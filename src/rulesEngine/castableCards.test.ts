import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import castableCards from "./castableCards.js";
import CastingError from "./CastingError.js";
import type { CastingCost } from "./castingCost.js";

function card(name: string): CardData {
  return { name, layout: "normal", manaCost: "", typeLine: "Artifact", oracleText: "", colorIdentity: [], faces: [] };
}

const signet = card("Arcane Signet");
const sol = card("Sol Ring");
const talisman = card("Talisman of Dominance");

const cost = (mana: number) => ({ payments: new Array(mana).fill({}) }) as unknown as CastingCost;

describe("castableCards", () => {
  it("lists the cards that can be cast with the mana each would take, in the order given", () => {
    const costs: Record<string, number> = { "Arcane Signet": 2, "Talisman of Dominance": 1 };

    const result = castableCards({ cards: [signet, talisman], castingCost: (name) => cost(costs[name]!) });

    expect(result).toEqual([
      { card: signet, manaToPay: 2 },
      { card: talisman, manaToPay: 1 },
    ]);
  });

  it("leaves out a card the rules engine will not let the player cast", () => {
    const castingCost = (name: string) => {
      if (name === "Sol Ring") throw new CastingError("cannot pay {1}");
      return cost(2);
    };

    const result = castableCards({ cards: [signet, sol, talisman], castingCost });

    expect(result.map((c) => c.card.name)).toEqual(["Arcane Signet", "Talisman of Dominance"]);
  });

  it("lets an error that is not a CastingError through, so a bug is not hidden as an uncastable card", () => {
    const castingCost = () => {
      throw new TypeError("broken");
    };

    expect(() => castableCards({ cards: [signet], castingCost })).toThrow(new TypeError("broken"));
  });

  it("lists nothing when there are no cards", () => {
    expect(castableCards({ cards: [], castingCost: () => cost(1) })).toEqual([]);
  });
});

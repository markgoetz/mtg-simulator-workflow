import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import CastingError from "./CastingError.js";
import castingCost from "./castingCost.js";
import CommandZone from "./CommandZone.js";
import type Permanent from "./Permanent.js";

function card(name: string, typeLine: string, manaCost: string, oracleText = ""): CardData {
  return { name, layout: "normal", manaCost, typeLine, oracleText, colorIdentity: [], faces: [] };
}

const forest = card("Forest", "Basic Land — Forest", "", "({T}: Add {G}.)");
const battlefield: Permanent[] = [{ card: forest, tapped: false, enteredTurn: 1 }];
const zones = (hand: CardData[]) => ({
  hand,
  commandZone: new CommandZone([]),
  battlefield,
  commanderColours: [],
  effects: new Map(),
  isSick: () => false,
});

describe("castingCost", () => {
  it("pays a card in hand with untapped lands", () => {
    const birds = card("Birds of Paradise", "Creature — Bird", "{G}");

    expect(castingCost("Birds of Paradise", zones([birds]))).toMatchObject({
      fromHand: true,
      tax: 0,
      payments: [{ source: battlefield[0], mana: "G" }],
    });
  });

  it("throws a CastingError naming the cost the lands cannot pay", () => {
    const signet = card("Arcane Signet", "Artifact", "{2}");

    expect(() => castingCost("Arcane Signet", zones([signet]))).toThrow(new CastingError("cannot pay {2}"));
  });

  it("throws a CastingError, not a plain Error, for a mana symbol the engine does not support", () => {
    const odd = card("Odd Card", "Artifact", "{Z}");

    expect(() => castingCost("Odd Card", zones([odd]))).toThrow(CastingError);
    expect(() => castingCost("Odd Card", zones([odd]))).toThrow(
      "Unsupported mana symbol {Z} in the mana cost of Odd Card",
    );
  });
});

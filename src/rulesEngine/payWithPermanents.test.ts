import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import type { CardEffects } from "../effectSchema/index.js";
import parseManaCost from "./parseManaCost.js";
import payWithPermanents from "./payWithPermanents.js";
import type Permanent from "./Permanent.js";

const signet: CardData = {
  name: "Arcane Signet",
  layout: "normal",
  manaCost: "{2}",
  typeLine: "Artifact",
  oracleText: "",
  colorIdentity: [],
  faces: [],
};
const signetEffects = new Map<string, CardEffects>([
  [
    "Arcane Signet",
    {
      status: "supported",
      description: {
        onResolve: [],
        tapForMana: ["commander-identity"],
        entersTapped: false,
        opponentFacing: [],
        ignoredParts: [],
      },
    },
  ],
]);
const battlefield: Permanent[] = [{ card: signet, tapped: false, enteredTurn: 1 }];

function pay(cost: string, commanderColours: string[]) {
  const request = {
    cost: parseManaCost({ manaCost: cost, cardName: "test" }),
    battlefield,
    commanderColours,
    effects: signetEffects,
  };
  return payWithPermanents({ ...request, isSick: () => false });
}

describe("payWithPermanents", () => {
  it("taps a commander-identity permanent for a colour of the commander", () => {
    expect(pay("{U}", ["U"])).toEqual([{ source: battlefield[0], mana: "U" }]);
  });

  it("adds no mana from a commander-identity permanent when the commanders have no colours", () => {
    expect(pay("{1}", [])).toBeUndefined();
  });
});

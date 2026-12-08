import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import castEvent from "./castEvent.js";

const marwyn: CardData = {
  name: "Marwyn, the Nurturer",
  layout: "normal",
  manaCost: "{2}{G}",
  typeLine: "Legendary Creature — Elf Druid",
  oracleText: "",
  colorIdentity: ["G"],
  faces: [],
};

describe("castEvent", () => {
  it("leaves commander tax out of the mana value", () => {
    const casting = { card: marwyn, fromHand: false, manaCost: "{2}{G}", tax: 2, payments: [] };

    expect(castEvent({ turn: 5, casting })).toMatchObject({
      type: "cast",
      turn: 5,
      card: "Marwyn, the Nurturer",
      manaCost: "{2}{G}",
      manaValue: 3,
      cardTypes: ["Creature"],
      destination: "battlefield",
      from: "command-zone",
      commanderTax: 2,
    });
  });
});

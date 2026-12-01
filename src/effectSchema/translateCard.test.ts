import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import recordedTranslator from "./recordedTranslator.js";
import translateCard from "./translateCard.js";

const card = (name: string): CardData => ({
  name,
  layout: "normal",
  manaCost: "{U}",
  typeLine: "Instant",
  oracleText: "",
  colorIdentity: ["U"],
  faces: [{ name, manaCost: "{U}", typeLine: "Instant", oracleText: "" }],
});

const DRAW_TWO = {
  fits: true,
  description: { onResolve: [{ type: "draw", count: 2 }], tapForMana: [], entersTapped: false, opponentFacing: [] },
};

describe("translateCard", () => {
  it("gives a card whose recorded translation is valid its effect description", () => {
    const translator = recordedTranslator({ Divination: DRAW_TWO });

    expect(translateCard({ card: card("Divination"), translator })).toEqual({
      status: "supported",
      description: DRAW_TWO.description,
    });
  });

  it("marks a card whose effect does not fit the schema unsupported, keeping the translator's explanation", () => {
    const translator = recordedTranslator({
      Brainstorm: { fits: false, why: "puts cards from the hand on top of the library" },
    });

    expect(translateCard({ card: card("Brainstorm"), translator })).toEqual({
      status: "unsupported",
      reason: "does not fit the schema",
      detail: "puts cards from the hand on top of the library",
    });
  });

  it("marks a card whose translation fails validation unsupported, listing the errors", () => {
    const translator = recordedTranslator({ Divination: { fits: true } });

    expect(translateCard({ card: card("Divination"), translator })).toEqual({
      status: "unsupported",
      reason: "translation failed validation",
      detail: "description must be an object",
    });
  });

  it("leaves a card the translator has no translation for untranslated", () => {
    expect(translateCard({ card: card("Opt"), translator: recordedTranslator({}) })).toEqual({
      status: "untranslated",
    });
  });
});

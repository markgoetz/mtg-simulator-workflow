import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import recordedTranslator from "./recordedTranslator.js";
import translateCard from "./translateCard.js";

const face = (name: string) => ({ name, manaCost: "{U}", typeLine: "Instant", oracleText: "" });

const card = (name: string, faces = [face(name)]): CardData => ({
  name,
  layout: faces.length > 1 ? "transform" : "normal",
  manaCost: "{U}",
  typeLine: "Instant",
  oracleText: "",
  colorIdentity: ["U"],
  faces,
});

const DRAW_TWO = {
  fits: true,
  description: {
    onResolve: [{ type: "draw", count: 2 }],
    tapForMana: [],
    entersTapped: false,
    opponentFacing: [],
    ignoredParts: [],
  },
};

describe("translateCard", () => {
  it("gives a card whose recorded translation is valid its effect description", () => {
    const translator = recordedTranslator({ Divination: { faces: [DRAW_TWO] } });

    expect(translateCard({ card: card("Divination"), translator })).toEqual({
      status: "supported",
      description: DRAW_TWO.description,
    });
  });

  it("marks a card whose effect does not fit the schema unsupported, keeping the translator's explanation", () => {
    const translator = recordedTranslator({
      Brainstorm: { faces: [{ fits: false, why: "puts cards from the hand on top of the library" }] },
    });

    expect(translateCard({ card: card("Brainstorm"), translator })).toEqual({
      status: "unsupported",
      reason: "does not fit the schema",
      detail: "puts cards from the hand on top of the library",
    });
  });

  it("marks a card whose translation fails validation unsupported, listing the errors", () => {
    const translator = recordedTranslator({ Divination: { faces: [{ fits: true }] } });

    expect(translateCard({ card: card("Divination"), translator })).toEqual({
      status: "unsupported",
      reason: "translation failed validation",
      detail: "faces[0].description must be an object",
    });
  });

  it("plays the front face of a card with two faces and ignores the back face", () => {
    const back = { fits: false, why: "casts the back face from the graveyard" };
    const translator = recordedTranslator({ Wear: { faces: [DRAW_TWO, back] } });

    expect(translateCard({ card: card("Wear", [face("Wear"), face("Tear")]), translator })).toEqual({
      status: "supported",
      description: DRAW_TWO.description,
    });
  });

  it("marks a card unsupported when its front face does not fit, even if its back face does", () => {
    const front = { fits: false, why: "reanimates a creature" };
    const translator = recordedTranslator({ Wear: { faces: [front, DRAW_TWO] } });

    expect(translateCard({ card: card("Wear", [face("Wear"), face("Tear")]), translator })).toEqual({
      status: "unsupported",
      reason: "does not fit the schema",
      detail: "reanimates a creature",
    });
  });

  it("marks a card unsupported when the translation has a different number of faces than the card", () => {
    const translator = recordedTranslator({ Wear: { faces: [DRAW_TWO] } });

    expect(translateCard({ card: card("Wear", [face("Wear"), face("Tear")]), translator })).toEqual({
      status: "unsupported",
      reason: "translation failed validation",
      detail: "the translation has 1 faces but the card has 2",
    });
  });

  it("leaves a card the translator has no translation for untranslated", () => {
    expect(translateCard({ card: card("Opt"), translator: recordedTranslator({}) })).toEqual({
      status: "untranslated",
    });
  });
});

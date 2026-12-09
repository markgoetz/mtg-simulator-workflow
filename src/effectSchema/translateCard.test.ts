import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import type EffectTranslation from "./EffectTranslation.js";
import type { FaceTranslation } from "./EffectTranslation.js";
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

const DRAW_TWO: FaceTranslation = {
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
    const translation: EffectTranslation = { faces: [DRAW_TWO] };

    expect(translateCard({ card: card("Divination"), translation })).toEqual({
      status: "supported",
      description: (DRAW_TWO as Extract<FaceTranslation, { fits: true }>).description,
    });
  });

  it("marks a card whose effect does not fit the schema unsupported, keeping the translator's explanation", () => {
    const translation: EffectTranslation = {
      faces: [{ fits: false, why: "puts cards from the hand on top of the library" }],
    };

    expect(translateCard({ card: card("Brainstorm"), translation })).toEqual({
      status: "unsupported",
      reason: "does not fit the schema",
      detail: "puts cards from the hand on top of the library",
    });
  });

  it("plays the front face of a card with two faces and ignores the back face", () => {
    const back: FaceTranslation = { fits: false, why: "casts the back face from the graveyard" };
    const translation: EffectTranslation = { faces: [DRAW_TWO, back] };

    expect(translateCard({ card: card("Wear", [face("Wear"), face("Tear")]), translation })).toEqual({
      status: "supported",
      description: (DRAW_TWO as Extract<FaceTranslation, { fits: true }>).description,
    });
  });

  it("marks a card unsupported when its front face does not fit, even if its back face does", () => {
    const front: FaceTranslation = { fits: false, why: "reanimates a creature" };
    const translation: EffectTranslation = { faces: [front, DRAW_TWO] };

    expect(translateCard({ card: card("Wear", [face("Wear"), face("Tear")]), translation })).toEqual({
      status: "unsupported",
      reason: "does not fit the schema",
      detail: "reanimates a creature",
    });
  });

  it("marks a card unsupported when the translation has a different number of faces than the card", () => {
    const translation: EffectTranslation = { faces: [DRAW_TWO] };

    expect(translateCard({ card: card("Wear", [face("Wear"), face("Tear")]), translation })).toEqual({
      status: "unsupported",
      reason: "translation failed validation",
      detail: "the translation has 1 faces but the card has 2",
    });
  });

  it("leaves a card the translator has no translation for untranslated", () => {
    expect(translateCard({ card: card("Opt"), translation: undefined })).toEqual({
      status: "untranslated",
    });
  });
});

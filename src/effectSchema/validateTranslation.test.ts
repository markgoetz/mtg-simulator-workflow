import { describe, expect, it } from "vitest";
import validateTranslation from "./validateTranslation.js";

const CULTIVATE = {
  fits: true,
  description: {
    onResolve: [
      {
        type: "search-library",
        filter: "basic-land",
        put: [{ zone: "battlefield", tapped: true }, { zone: "hand" }],
      },
    ],
    tapForMana: [],
    entersTapped: false,
    opponentFacing: [],
  },
};

const withDescription = (description: Record<string, unknown>) => ({
  fits: true,
  description: { ...CULTIVATE.description, ...description },
});

const MANA_ERROR =
  'must be one of "W", "U", "B", "R", "G", "C", "any-color", "commander-identity" or a non-empty array of mana symbols';

describe("validateTranslation", () => {
  it("accepts a land search that puts one land onto the battlefield tapped and one into the hand", () => {
    expect(validateTranslation(CULTIVATE)).toEqual({ valid: true, translation: CULTIVATE });
  });

  it("accepts draw, put-onto-battlefield, every kind of mana and opponent-facing parts", () => {
    const translation = withDescription({
      onResolve: [
        { type: "draw", count: 2 },
        { type: "put-onto-battlefield", from: "hand", filter: "land", count: 1, tapped: false },
      ],
      tapForMana: ["C", ["G", "U"], "any-color", "commander-identity"],
      entersTapped: true,
      opponentFacing: ["Each opponent discards a card."],
    });

    expect(validateTranslation(translation)).toEqual({ valid: true, translation });
  });

  it("accepts a translation saying the effect does not fit the schema", () => {
    const translation = { fits: false, why: "puts cards from the hand on top of the library" };

    expect(validateTranslation(translation)).toEqual({ valid: true, translation });
  });

  it.each([
    ["not an object", "Draw a card.", "the translation must be an object"],
    ["no fits flag", { description: CULTIVATE.description }, "fits must be true or false"],
    ["no reason when it does not fit", { fits: false }, "why must be a non-empty string"],
    ["no description", { fits: true }, "description must be an object"],
    ["an unknown key", { ...CULTIVATE, extra: 1 }, "the translation has an unknown key: extra"],
    [
      "an unknown effect type",
      withDescription({ onResolve: [{ type: "mill", count: 2 }] }),
      'description.onResolve[0].type must be one of "draw", "search-library", "put-onto-battlefield"',
    ],
    [
      "a draw count of zero",
      withDescription({ onResolve: [{ type: "draw", count: 0 }] }),
      "description.onResolve[0].count must be a positive integer",
    ],
    [
      "a fractional draw count",
      withDescription({ onResolve: [{ type: "draw", count: 1.5 }] }),
      "description.onResolve[0].count must be a positive integer",
    ],
    [
      "an unknown card filter",
      withDescription({ onResolve: [{ type: "search-library", filter: "creature", put: [{ zone: "hand" }] }] }),
      'description.onResolve[0].filter must be one of "land", "basic-land"',
    ],
    [
      "a search with nowhere to put the card",
      withDescription({ onResolve: [{ type: "search-library", filter: "land", put: [] }] }),
      "description.onResolve[0].put must be a non-empty array",
    ],
    [
      "a battlefield destination without tapped",
      withDescription({ onResolve: [{ type: "search-library", filter: "land", put: [{ zone: "battlefield" }] }] }),
      "description.onResolve[0].put[0].tapped must be true or false",
    ],
    [
      "an unknown destination",
      withDescription({ onResolve: [{ type: "search-library", filter: "land", put: [{ zone: "graveyard" }] }] }),
      'description.onResolve[0].put[0].zone must be one of "hand", "battlefield"',
    ],
    [
      "put-onto-battlefield from somewhere other than the hand",
      withDescription({
        onResolve: [{ type: "put-onto-battlefield", from: "graveyard", filter: "land", count: 1, tapped: false }],
      }),
      'description.onResolve[0].from must be one of "hand"',
    ],
    [
      "an unknown key in an effect",
      withDescription({ onResolve: [{ type: "draw", count: 1, player: "opponent" }] }),
      "description.onResolve[0] has an unknown key: player",
    ],
    ["an unknown mana symbol", withDescription({ tapForMana: ["X"] }), `description.tapForMana[0] ${MANA_ERROR}`],
    ["an empty mana choice", withDescription({ tapForMana: [[]] }), `description.tapForMana[0] ${MANA_ERROR}`],
    [
      "a missing entersTapped",
      { fits: true, description: { onResolve: [], tapForMana: [], opponentFacing: [] } },
      "description.entersTapped must be true or false",
    ],
    [
      "an opponent-facing part that is not text",
      withDescription({ opponentFacing: [3] }),
      "description.opponentFacing[0] must be a non-empty string",
    ],
  ])("rejects %s, saying where", (_, translation, error) => {
    const result = validateTranslation(translation);

    expect(result.valid).toBe(false);
    expect(result.valid === false && result.errors).toContain(error);
  });

  it("reports every error at once", () => {
    const result = validateTranslation({
      fits: true,
      description: { onResolve: "draw", tapForMana: [], entersTapped: "no", opponentFacing: [] },
    });

    expect(result).toEqual({
      valid: false,
      errors: ["description.onResolve must be an array", "description.entersTapped must be true or false"],
    });
  });
});

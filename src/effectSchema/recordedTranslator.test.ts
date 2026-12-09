import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import InvalidTranslationError from "./InvalidTranslationError.js";
import recordedTranslator from "./recordedTranslator.js";

const card = (name: string): CardData => ({
  name,
  layout: "normal",
  manaCost: "{U}",
  typeLine: "Instant",
  oracleText: "",
  colorIdentity: ["U"],
  faces: [{ name, manaCost: "{U}", typeLine: "Instant", oracleText: "" }],
});

const DOES_NOT_FIT = { faces: [{ fits: false, why: "puts cards from the hand on top of the library" }] };

describe("recordedTranslator", () => {
  it("replays the recording of a card", async () => {
    const translator = recordedTranslator({ Brainstorm: DOES_NOT_FIT });

    expect(await translator.translate(card("Brainstorm"))).toEqual(DOES_NOT_FIT);
  });

  it("has no translation for a card it has no recording of", async () => {
    expect(await recordedTranslator({}).translate(card("Opt"))).toBeUndefined();
  });

  it("rejects with an InvalidTranslationError, listing the errors, for a recording that does not match the schema", async () => {
    const translator = recordedTranslator({ Divination: { faces: [{ fits: true }] } });

    const failure = await translator.translate(card("Divination")).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(InvalidTranslationError);
    expect((failure as InvalidTranslationError).errors).toEqual(["faces[0].description must be an object"]);
  });
});

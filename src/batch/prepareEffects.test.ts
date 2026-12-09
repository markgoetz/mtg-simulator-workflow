import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadCardCache, resolveDecklist } from "../cardData/index.js";
import { parseDecklist } from "../decklist/index.js";
import { recordedTranslator, type EffectTranslator } from "../effectSchema/index.js";
import prepareEffects from "./prepareEffects.js";

const cardCache = loadCardCache(
  fileURLToPath(new URL("../cardData/fixtures/oracle-cards-sample.jsonl", import.meta.url)),
);
const resolved = resolveDecklist(
  parseDecklist("Commander\n1 Atraxa, Praetors' Voice\n\nDeck\n3 Forest\n1 Divination\n1 Sol Ring"),
  cardCache,
);

const DRAW_TWO = {
  faces: [
    {
      fits: true,
      description: {
        onResolve: [{ type: "draw", count: 2 }],
        tapForMana: [],
        entersTapped: false,
        opponentFacing: [],
        ignoredParts: [],
      },
    },
  ],
};

describe("prepareEffects", () => {
  it("gives every card of the Decklist, commanders included, its effects", async () => {
    const translator = recordedTranslator({
      Divination: DRAW_TWO,
      "Sol Ring": { faces: [{ fits: false, why: "a recorded test translation" }] },
    });

    const effects = await prepareEffects({ resolved, translator });

    expect(Object.fromEntries(effects)).toEqual({
      "Atraxa, Praetors' Voice": { status: "untranslated" },
      Forest: { status: "untranslated" },
      Divination: { status: "supported", description: DRAW_TWO.faces[0]!.description },
      "Sol Ring": { status: "unsupported", reason: "does not fit the schema", detail: "a recorded test translation" },
    });
  });

  it("marks a card unsupported, keeping the errors, when its translation does not match the schema", async () => {
    const translator = recordedTranslator({ Divination: { faces: [{ fits: true }] } });

    const effects = await prepareEffects({ resolved, translator });

    expect(effects.get("Divination")).toEqual({
      status: "unsupported",
      reason: "translation failed validation",
      detail: "faces[0].description must be an object",
    });
    expect(effects.get("Sol Ring")).toEqual({ status: "untranslated" });
  });

  it("asks the translator once for a card on several Decklist lines", async () => {
    const twoLines = resolveDecklist(
      parseDecklist("Commander\n1 Atraxa, Praetors' Voice\n\nDeck\n2 Forest\n1 Divination\n1 Forest"),
      cardCache,
    );
    const asked: string[] = [];
    const translator: EffectTranslator = {
      translate: (card) => {
        asked.push(card.name);
        return Promise.resolve(undefined);
      },
    };

    await prepareEffects({ resolved: twoLines, translator });

    expect(twoLines.cards.filter((c) => c.cardData.name === "Forest")).toHaveLength(2);
    expect(asked.sort()).toEqual(["Atraxa, Praetors' Voice", "Divination", "Forest"]);
  });

  it("fails, naming the card, when the translator fails", async () => {
    const translator: EffectTranslator = {
      translate: (card) =>
        card.name === "Divination" ? Promise.reject(new Error("the API is down")) : Promise.resolve(undefined),
    };

    await expect(prepareEffects({ resolved, translator })).rejects.toThrow(
      "Translating Divination failed: the API is down",
    );
  });
});

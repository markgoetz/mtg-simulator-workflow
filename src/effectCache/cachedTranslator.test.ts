import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import {
  effectSchemaVersion,
  InvalidTranslationError,
  type EffectTranslation,
  type EffectTranslator,
} from "../effectSchema/index.js";
import cachedTranslator from "./cachedTranslator.js";

const card = (name: string, oracleText = "Draw two cards."): CardData => ({
  name,
  layout: "normal",
  manaCost: "{2}{U}",
  typeLine: "Sorcery",
  oracleText,
  colorIdentity: ["U"],
  faces: [{ name, manaCost: "{2}{U}", typeLine: "Sorcery", oracleText }],
});

const DRAW_TWO: EffectTranslation = {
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
const DOES_NOT_FIT: EffectTranslation = {
  faces: [{ fits: false, why: "puts cards from the hand on top of the library" }],
};
const INVALID = new InvalidTranslationError(["faces[0].description must be an object"]);

/** A translator that answers from a queue, one answer per call, and counts its calls. */
function queued(...answers: (EffectTranslation | Error | undefined)[]) {
  const calls: string[] = [];
  const translator: EffectTranslator = {
    translate: (c) => {
      calls.push(c.name);
      const answer = answers.shift();
      return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
    },
  };
  return { translator, calls };
}

const directory = () => join(mkdtempSync(join(tmpdir(), "effectCache-")), "effects");
const files = (dir: string) => readdirSync(dir).sort();
const read = (dir: string, file: string) => JSON.parse(readFileSync(join(dir, file), "utf8")) as unknown;

describe("cachedTranslator", () => {
  it("translates a card it has no file for and writes the translation with its oracle text and schema version", async () => {
    const dir = directory();
    const { translator } = queued(DRAW_TWO);

    expect(await cachedTranslator({ translator, directory: dir }).translate(card("Divination"))).toEqual(DRAW_TWO);

    expect(files(dir)).toEqual(["divination.json"]);
    expect(read(dir, "divination.json")).toEqual({
      schemaVersion: effectSchemaVersion,
      oracleText: "Draw two cards.",
      ...DRAW_TWO,
    });
  });

  it("answers from the file without asking the translator again", async () => {
    const dir = directory();
    const { translator, calls } = queued(DRAW_TWO, DOES_NOT_FIT);
    const cached = cachedTranslator({ translator, directory: dir });

    await cached.translate(card("Divination"));

    expect(await cached.translate(card("Divination"))).toEqual(DRAW_TWO);
    expect(calls).toEqual(["Divination"]);
  });

  it("answers from files written by an earlier run", async () => {
    const dir = directory();
    await cachedTranslator({ translator: queued(DRAW_TWO).translator, directory: dir }).translate(card("Divination"));
    const { translator, calls } = queued();

    expect(await cachedTranslator({ translator, directory: dir }).translate(card("Divination"))).toEqual(DRAW_TWO);
    expect(calls).toEqual([]);
  });

  it("keeps a translation saying the card does not fit, so it is not asked again", async () => {
    const dir = directory();
    const { translator, calls } = queued(DOES_NOT_FIT);
    const cached = cachedTranslator({ translator, directory: dir });

    await cached.translate(card("Brainstorm"));

    expect(await cached.translate(card("Brainstorm"))).toEqual(DOES_NOT_FIT);
    expect(calls).toEqual(["Brainstorm"]);
  });

  it("translates a card again when its oracle text changed", async () => {
    const dir = directory();
    const { translator, calls } = queued(DRAW_TWO, DOES_NOT_FIT);
    const cached = cachedTranslator({ translator, directory: dir });
    await cached.translate(card("Divination"));

    expect(await cached.translate(card("Divination", "Draw three cards."))).toEqual(DOES_NOT_FIT);

    expect(calls).toEqual(["Divination", "Divination"]);
    expect(read(dir, "divination.json")).toMatchObject({ oracleText: "Draw three cards.", ...DOES_NOT_FIT });
  });

  it("translates a card again when its file was made under another schema version", async () => {
    const dir = directory();
    await cachedTranslator({ translator: queued(DRAW_TWO).translator, directory: dir }).translate(card("Divination"));
    const file = join(dir, "divination.json");
    writeFileSync(file, JSON.stringify({ ...(read(dir, "divination.json") as object), schemaVersion: 0 }));
    const { translator, calls } = queued(DOES_NOT_FIT);

    expect(await cachedTranslator({ translator, directory: dir }).translate(card("Divination"))).toEqual(DOES_NOT_FIT);
    expect(calls).toEqual(["Divination"]);
  });

  it("translates a card again when its file cannot be read", async () => {
    const dir = directory();
    await cachedTranslator({ translator: queued(DRAW_TWO).translator, directory: dir }).translate(card("Divination"));
    writeFileSync(join(dir, "divination.json"), "{ not json");
    const { translator } = queued(DOES_NOT_FIT);

    expect(await cachedTranslator({ translator, directory: dir }).translate(card("Divination"))).toEqual(DOES_NOT_FIT);
    expect(read(dir, "divination.json")).toMatchObject(DOES_NOT_FIT);
  });

  it("asks once more when the translation is invalid, and keeps the valid one", async () => {
    const dir = directory();
    const { translator, calls } = queued(INVALID, DRAW_TWO);

    expect(await cachedTranslator({ translator, directory: dir }).translate(card("Divination"))).toEqual(DRAW_TWO);
    expect(calls).toEqual(["Divination", "Divination"]);
    expect(read(dir, "divination.json")).toMatchObject(DRAW_TWO);
  });

  it("fails with the error of a translation that is invalid twice, writing no file", async () => {
    const dir = directory();
    const { translator, calls } = queued(INVALID, INVALID, DRAW_TWO);

    await expect(cachedTranslator({ translator, directory: dir }).translate(card("Divination"))).rejects.toBe(INVALID);
    expect(calls).toEqual(["Divination", "Divination"]);
    expect(() => readdirSync(dir)).toThrow();
  });

  it("hands over no translation, writing no file, when the translator has none", async () => {
    const dir = directory();
    const { translator } = queued(undefined);

    expect(await cachedTranslator({ translator, directory: dir }).translate(card("Divination"))).toBeUndefined();
    expect(() => readdirSync(dir)).toThrow();
  });

  it("fails when the translator fails, keeping the files already written", async () => {
    const dir = directory();
    const { translator } = queued(DRAW_TWO, new Error("the API is down"));
    const cached = cachedTranslator({ translator, directory: dir });
    await cached.translate(card("Divination"));

    await expect(cached.translate(card("Opt"))).rejects.toThrow("the API is down");
    expect(files(dir)).toEqual(["divination.json"]);
  });

  it("names the file after the card name in lower case, with words joined by hyphens", async () => {
    const dir = directory();
    const { translator } = queued(DRAW_TWO, DRAW_TWO, DRAW_TWO);
    const cached = cachedTranslator({ translator, directory: dir });

    await cached.translate(card("Wear // Tear"));
    await cached.translate(card("Jötun Grunt"));
    await cached.translate(card("Lim-Dûl's Vault"));

    expect(files(dir)).toEqual(["jotun-grunt.json", "lim-dul-s-vault.json", "wear-tear.json"]);
  });
});

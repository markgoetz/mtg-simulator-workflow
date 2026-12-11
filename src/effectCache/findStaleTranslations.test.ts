import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { CardData, ResolvedDecklist } from "../cardData/index.js";
import type { EffectTranslation } from "../effectSchema/index.js";
import cachedTranslator from "./cachedTranslator.js";
import findStaleTranslations from "./findStaleTranslations.js";

const card = (name: string, oracleText = "Draw two cards."): CardData => ({
  name,
  layout: "normal",
  manaCost: "{2}{U}",
  typeLine: "Sorcery",
  oracleText,
  colorIdentity: ["U"],
  faces: [{ name, manaCost: "{2}{U}", typeLine: "Sorcery", oracleText }],
});

const decklist = (commanders: CardData[], cards: CardData[]): ResolvedDecklist => ({
  commanders,
  cards: cards.map((cardData, index) => ({ cardData, quantity: 1, line: index + 1 })),
  notFound: [],
});

const DOES_NOT_FIT: EffectTranslation = { faces: [{ fits: false, why: "known" }] };

/** Caches the given cards in a fresh directory, as a Batch that translated them would have. */
async function cacheInFreshDirectory(...cards: CardData[]): Promise<string> {
  const directory = join(mkdtempSync(join(tmpdir(), "stale-")), "effects");
  const translator = cachedTranslator({ translator: { translate: () => Promise.resolve(DOES_NOT_FIT) }, directory });
  for (const c of cards) await translator.translate(c);
  return directory;
}

describe("findStaleTranslations", () => {
  it("lists the cards with no cache file, commanders first, each once", async () => {
    const directory = await cacheInFreshDirectory(card("Brainstorm"));

    const stale = findStaleTranslations({
      resolved: decklist([card("Pir")], [card("Divination"), card("Brainstorm"), card("Divination")]),
      directory,
    });

    expect(stale).toEqual(["Pir", "Divination"]);
  });

  it("lists nothing when every card is cached", async () => {
    const directory = await cacheInFreshDirectory(card("Pir"), card("Brainstorm"));

    expect(findStaleTranslations({ resolved: decklist([card("Pir")], [card("Brainstorm")]), directory })).toEqual([]);
  });

  it("lists a card whose oracle text has changed since it was cached", async () => {
    const directory = await cacheInFreshDirectory(card("Divination", "Draw two cards."));

    const stale = findStaleTranslations({
      resolved: decklist([], [card("Divination", "Draw three cards.")]),
      directory,
    });

    expect(stale).toEqual(["Divination"]);
  });

  it("lists a card whose cache file was made under another schema version", async () => {
    const directory = await cacheInFreshDirectory(card("Divination"));
    writeFileSync(
      join(directory, "divination.json"),
      JSON.stringify({ schemaVersion: 0, oracleText: "Draw two cards.", ...DOES_NOT_FIT }),
    );

    expect(findStaleTranslations({ resolved: decklist([], [card("Divination")]), directory })).toEqual(["Divination"]);
  });

  it("lists every card when the directory does not exist", () => {
    const directory = join(tmpdir(), "no-such-effects-directory");

    expect(findStaleTranslations({ resolved: decklist([], [card("Divination")]), directory })).toEqual(["Divination"]);
  });
});

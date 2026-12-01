import { join } from "node:path";
import { describe, expect, it } from "vitest";
import defaultLogDirectory from "./defaultLogDirectory.js";

describe("defaultLogDirectory", () => {
  it("puts the folder for a seed in a subfolder of batches/ named after the Decklist file, without its extension", () => {
    expect(defaultLogDirectory({ decklistPath: join("decks", "marwyn.txt"), seed: 42 })).toBe(
      join("batches", "marwyn", "seed-42"),
    );
  });

  it("uses only the file name, not the folders it is in", () => {
    expect(defaultLogDirectory({ decklistPath: join("/", "home", "me", "decks", "atraxa.txt"), seed: 1 })).toBe(
      join("batches", "atraxa", "seed-1"),
    );
  });

  it("lowercases the name, drops apostrophes and accents, and joins other symbols with single hyphens", () => {
    expect(defaultLogDirectory({ decklistPath: "Marwyn's Elves (v2).txt", seed: 1 })).toBe(
      join("batches", "marwyns-elves-v2", "seed-1"),
    );
    expect(defaultLogDirectory({ decklistPath: "Jötun_Æther.dck", seed: 1 })).toBe(
      join("batches", "jotun-aether", "seed-1"),
    );
  });

  it("keeps a name with no letters or digits from collapsing into the batches/ folder itself", () => {
    expect(defaultLogDirectory({ decklistPath: "!!!.txt", seed: 3 })).toBe(join("batches", "decklist", "seed-3"));
  });
});

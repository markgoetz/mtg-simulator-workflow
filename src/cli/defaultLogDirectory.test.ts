import { join } from "node:path";
import { describe, expect, it } from "vitest";
import defaultLogDirectory from "./defaultLogDirectory.js";

describe("defaultLogDirectory", () => {
  it("puts the Game logs of a seed in a subfolder of results/ named after the Decklist file, without its extension", () => {
    expect(defaultLogDirectory({ decklistPath: join("decks", "marwyn.txt"), seed: 42 })).toBe(
      join("results", "marwyn", "seed-42", "gamelogs"),
    );
  });

  it("uses only the file name, not the folders it is in", () => {
    expect(defaultLogDirectory({ decklistPath: join("/", "home", "me", "decks", "atraxa.txt"), seed: 1 })).toBe(
      join("results", "atraxa", "seed-1", "gamelogs"),
    );
  });

  it("lowercases the name, drops apostrophes and accents, and joins other symbols with single hyphens", () => {
    expect(defaultLogDirectory({ decklistPath: "Marwyn's Elves (v2).txt", seed: 1 })).toBe(
      join("results", "marwyns-elves-v2", "seed-1", "gamelogs"),
    );
    expect(defaultLogDirectory({ decklistPath: "Jötun_Æther.dck", seed: 1 })).toBe(
      join("results", "jotun-aether", "seed-1", "gamelogs"),
    );
  });

  it("keeps a name with no letters or digits from collapsing into the results/ folder itself", () => {
    expect(defaultLogDirectory({ decklistPath: "!!!.txt", seed: 3 })).toBe(
      join("results", "decklist", "seed-3", "gamelogs"),
    );
  });
});

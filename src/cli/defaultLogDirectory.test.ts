import { join } from "node:path";
import { describe, expect, it } from "vitest";
import defaultLogDirectory from "./defaultLogDirectory.js";

describe("defaultLogDirectory", () => {
  it("puts the folder for a seed in a subfolder of runs/ named after the commander", () => {
    expect(defaultLogDirectory({ commanders: ["Marwyn, the Nurturer"], seed: 42 })).toBe(
      join("runs", "marwyn-the-nurturer", "seed-42"),
    );
  });

  it("drops apostrophes and accents and joins other punctuation with single hyphens", () => {
    expect(defaultLogDirectory({ commanders: ["Atraxa, Praetors' Voice"], seed: 1 })).toBe(
      join("runs", "atraxa-praetors-voice", "seed-1"),
    );
    expect(defaultLogDirectory({ commanders: ["Jötun Grunt // Æther"], seed: 1 })).toBe(
      join("runs", "jotun-grunt-aether", "seed-1"),
    );
  });

  it("names both partner commanders, in Decklist order", () => {
    expect(defaultLogDirectory({ commanders: ["Tymna the Weaver", "Thrasios, Triton Hero"], seed: 7 })).toBe(
      join("runs", "tymna-the-weaver-and-thrasios-triton-hero", "seed-7"),
    );
  });
});

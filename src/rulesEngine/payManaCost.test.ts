import { describe, expect, it } from "vitest";
import payManaCost from "./payManaCost.js";

const forest = { source: "Forest", options: ["G"] };
const tower = { source: "Tower", options: ["W", "U", "B", "G"] };

describe("payManaCost", () => {
  it("spends the flexible source on the colour only it can make", () => {
    const cost = { coloured: [["G"], ["W"]], generic: 0 };
    const payments = payManaCost(cost, [tower, forest]);
    expect(payments?.map((p) => [p.source, p.mana]).sort()).toEqual([
      ["Forest", "G"],
      ["Tower", "W"],
    ]);
  });

  it("pays the generic part with whatever is left", () => {
    expect(
      payManaCost({ coloured: [["W"]], generic: 1 }, [forest, tower])
        ?.map((p) => p.source)
        .sort(),
    ).toEqual(["Forest", "Tower"]);
  });

  it("cannot pay when no source makes the colour", () => {
    expect(payManaCost({ coloured: [["R"]], generic: 0 }, [forest, tower])).toBeUndefined();
  });

  it("cannot pay when there are too few sources", () => {
    expect(payManaCost({ coloured: [], generic: 3 }, [forest, tower])).toBeUndefined();
  });

  describe("a source that adds two mana, listed once per mana", () => {
    const solRing = [
      { source: "Sol Ring", options: ["C"] },
      { source: "Sol Ring", options: ["C"] },
    ];
    const pay = (generic: number, coloured: string[][] = []) =>
      payManaCost({ coloured, generic }, [forest, ...solRing, { ...forest, source: "Forest 2" }])
        ?.map((p) => p.source)
        .sort();

    it("pays two generic with both of its mana rather than tapping two lands", () => {
      expect(pay(2)).toEqual(["Sol Ring", "Sol Ring"]);
    });

    it("pays one generic with a land rather than wasting half of it", () => {
      expect(pay(1)).toEqual(["Forest"]);
    });

    it("pays three generic with all of it and one land", () => {
      expect(pay(3)).toEqual(["Forest", "Sol Ring", "Sol Ring"]);
    });

    it("pays the rest of the generic from a source already tapped for a coloured symbol", () => {
      const birds = [
        { source: "Two-mana dork", options: ["G"] },
        { source: "Two-mana dork", options: ["G"] },
      ];
      const paid = payManaCost({ coloured: [["G"]], generic: 1 }, [...birds, forest, ...solRing]);
      expect(paid?.map((p) => p.source)).toEqual(["Two-mana dork", "Two-mana dork"]);
    });
  });

  it("cannot pay generic mana from a source that makes no mana", () => {
    expect(payManaCost({ coloured: [], generic: 1 }, [{ source: "Dud", options: [] }])).toBeUndefined();
  });
});

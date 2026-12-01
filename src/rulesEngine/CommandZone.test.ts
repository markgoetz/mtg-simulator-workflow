import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import CommandZone from "./CommandZone.js";

const commander = (name: string): CardData => ({
  name,
  layout: "normal",
  manaCost: "{2}{G}",
  typeLine: "Legendary Creature",
  oracleText: "",
  colorIdentity: ["G"],
  faces: [],
});

describe("CommandZone", () => {
  const marwyn = commander("Marwyn, the Nurturer");
  const thrasios = commander("Thrasios, Triton Hero");
  const tymna = commander("Tymna the Weaver");

  it("starts with every commander in it and no commander tax", () => {
    const zone = new CommandZone([thrasios, tymna]);

    expect(zone.cards).toEqual([thrasios, tymna]);
    expect(zone.tax(thrasios)).toBe(0);
    expect(zone.tax(tymna)).toBe(0);
  });

  it("finds a commander in it by name", () => {
    const zone = new CommandZone([marwyn]);

    expect(zone.find("Marwyn, the Nurturer")).toBe(marwyn);
    expect(zone.find("Forest")).toBeUndefined();
  });

  it("takes a cast commander out and charges {2} more for its next cast", () => {
    const zone = new CommandZone([marwyn]);

    zone.cast(marwyn);

    expect(zone.cards).toEqual([]);
    expect(zone.find("Marwyn, the Nurturer")).toBeUndefined();
    expect(zone.tax(marwyn)).toBe(2);
  });

  it("keeps the commander tax when the commander returns, adding {2} for each cast", () => {
    const zone = new CommandZone([marwyn]);

    zone.cast(marwyn);
    zone.return(marwyn);
    expect(zone.cards).toEqual([marwyn]);
    expect(zone.tax(marwyn)).toBe(2);

    zone.cast(marwyn);
    zone.return(marwyn);
    expect(zone.tax(marwyn)).toBe(4);
  });

  it("keeps the commander tax when a different copy of the commander's card data returns", () => {
    const zone = new CommandZone([marwyn]);

    zone.cast(marwyn);
    zone.return({ ...marwyn });

    expect(zone.tax(marwyn)).toBe(2);
    expect(zone.find("Marwyn, the Nurturer")).toEqual(marwyn);
  });

  it("counts the commander tax for each commander separately", () => {
    const zone = new CommandZone([thrasios, tymna]);

    zone.cast(thrasios);
    zone.return(thrasios);
    zone.cast(thrasios);

    expect(zone.tax(thrasios)).toBe(4);
    expect(zone.tax(tymna)).toBe(0);
    expect(zone.cards).toEqual([tymna]);
  });

  it("refuses to cast a commander that is not in it, or return a card that is not a commander", () => {
    const zone = new CommandZone([marwyn]);

    zone.cast(marwyn);
    expect(() => zone.cast(marwyn)).toThrow("Cannot cast Marwyn, the Nurturer: it is not in the command zone");
    expect(() => zone.return(thrasios)).toThrow(
      "Cannot return Thrasios, Triton Hero to the command zone: it is not a commander",
    );
  });
});

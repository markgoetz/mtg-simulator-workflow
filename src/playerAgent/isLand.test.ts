import { describe, expect, it } from "vitest";
import type { CardData, CardFace } from "../cardData/index.js";
import isLand from "./isLand.js";

function card(name: string, typeLine: string, faces: CardFace[] = []): CardData {
  return { name, layout: "normal", manaCost: "", typeLine, oracleText: "", colorIdentity: [], faces };
}

const face = (name: string, typeLine: string): CardFace => ({ name, manaCost: "", typeLine, oracleText: "" });

describe("isLand", () => {
  it.each([
    ["Forest", "Basic Land — Forest"],
    ["Command Tower", "Land"],
    ["Urza's Saga", "Enchantment Land — Urza's Saga"],
    ["Seat of the Synod", "Artifact Land"],
    ["Dryad Arbor", "Land Creature — Forest Dryad"],
  ])("is true for %s (%s)", (name, typeLine) => {
    expect(isLand(card(name, typeLine))).toBe(true);
  });

  it.each([
    ["Sol Ring", "Artifact"],
    ["Birds of Paradise", "Creature — Bird"],
    ["Islandwalk Guide", "Creature — Island Spirit"],
    ["Landfall Bear", "Creature — Bear"],
  ])("is false for %s (%s): Land is not one of its card types", (name, typeLine) => {
    expect(isLand(card(name, typeLine))).toBe(false);
  });

  it("goes by the front face of a two-faced card", () => {
    const awakening = card("Valakut Awakening // Valakut Stoneforge", "Instant // Land", [
      face("Valakut Awakening", "Instant"),
      face("Valakut Stoneforge", "Land"),
    ]);
    const pathway = card("Clearwater Pathway // Murkwater Pathway", "Land // Land", [
      face("Clearwater Pathway", "Land"),
      face("Murkwater Pathway", "Land"),
    ]);

    expect(isLand(awakening)).toBe(false);
    expect(isLand(pathway)).toBe(true);
  });
});

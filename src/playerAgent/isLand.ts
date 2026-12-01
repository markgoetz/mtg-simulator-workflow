import type { CardData } from "../cardData/index.js";

/** Whether a card's front face is a land: "Land" is one of its card types, not just part of a subtype or name. */
export default function isLand(card: CardData): boolean {
  const frontTypeLine = card.faces[0]?.typeLine ?? card.typeLine;
  return frontTypeLine.split("—")[0]!.split(/\s+/).includes("Land");
}

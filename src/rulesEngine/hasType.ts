import type { CardData } from "../cardData/index.js";

/** Whether the card's front face has the card type (such as "Land" or "Creature"); subtypes after the dash are ignored. */
export default function hasType(card: CardData, type: string): boolean {
  const frontTypeLine = card.faces[0]?.typeLine ?? card.typeLine;
  const types = frontTypeLine.split("—")[0]!.split(/\s+/);
  return types.includes(type);
}

const PERMANENT_TYPES = ["Creature", "Artifact", "Enchantment", "Planeswalker", "Battle"];

/** Whether the card stays on the battlefield once it resolves, rather than going to the graveyard. */
export const isPermanent = (card: CardData) => PERMANENT_TYPES.some((type) => hasType(card, type));

export const isCreature = (card: CardData) => hasType(card, "Creature");

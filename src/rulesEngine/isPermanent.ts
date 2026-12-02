import type { CardData } from "../cardData/index.js";
import hasType from "./hasType.js";

const PERMANENT_TYPES = ["Creature", "Artifact", "Enchantment", "Planeswalker", "Battle"];

/** Whether the card stays on the battlefield once it resolves, rather than going to the graveyard. */
export default function isPermanent(card: CardData): boolean {
  return PERMANENT_TYPES.some((type) => hasType(card, type));
}

import type { CardData } from "../cardData/index.js";
import hasType from "./hasType.js";

const CARD_TYPES = ["Artifact", "Battle", "Creature", "Enchantment", "Instant", "Kindred", "Planeswalker", "Sorcery"];

/** The card types of a spell's front face, such as ["Artifact", "Creature"]. Lands are never spells. */
export default function cardTypes(card: CardData): string[] {
  return CARD_TYPES.filter((type) => hasType(card, type));
}

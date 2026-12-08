import type { CardData, CardType } from "../cardData/index.js";
import hasType from "./hasType.js";

const CARD_TYPES: readonly CardType[] = [
  "Artifact",
  "Battle",
  "Creature",
  "Enchantment",
  "Instant",
  "Kindred",
  "Land",
  "Planeswalker",
  "Sorcery",
];

/** The card types of a card's front face, such as ["Artifact", "Creature"]. */
export default function cardTypes(card: CardData): CardType[] {
  return CARD_TYPES.filter((type) => hasType(card, type));
}

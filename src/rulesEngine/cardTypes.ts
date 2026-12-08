import { CARD_TYPES, type CardData, type CardType } from "../cardData/index.js";
import hasType from "./hasType.js";

/** The card types of a card's front face, such as ["Artifact", "Creature"]. */
export default function cardTypes(card: CardData): CardType[] {
  return CARD_TYPES.filter((type) => hasType(card, type));
}

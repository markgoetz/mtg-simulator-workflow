import type { CardData } from "../cardData/index.js";
import hasType from "./hasType.js";

export default function isCreature(card: CardData): boolean {
  return hasType(card, "Creature");
}

import type { CardType } from "../cardData/index.js";

export type SpellGroup = "creature" | "otherPermanent" | "instantOrSorcery";

/**
 * Which one group a spell falls in, from its front face's card types. A creature is a creature even if it is also an
 * artifact or enchantment. Lands are never cast, so they have no group; counterspells are not considered.
 */
export default function spellGroupOf(cardTypes: readonly CardType[]): SpellGroup {
  if (cardTypes.includes("Creature")) return "creature";
  if (cardTypes.includes("Instant") || cardTypes.includes("Sorcery")) return "instantOrSorcery";
  return "otherPermanent";
}

import type { CardType } from "../cardData/index.js";
import createPerTurnTally, { type PerTurnTally } from "./createPerTurnTally.js";

export type SpellGroup = "creature" | "otherPermanent" | "instantOrSorcery";

/**
 * Which one group a spell falls in, from its front face's card types. A creature is a creature even if it is also an
 * artifact or enchantment. Lands are never cast, so they have no group; counterspells are not considered.
 */
function spellGroupOf(cardTypes: readonly CardType[]): SpellGroup {
  if (cardTypes.includes("Creature")) return "creature";
  if (cardTypes.includes("Instant") || cardTypes.includes("Sorcery")) return "instantOrSorcery";
  return "otherPermanent";
}

/**
 * Starts an empty tally of the spells of one group cast by the end of each turn, from any zone. The other permanents
 * are artifacts, enchantments, planeswalkers and battles.
 */
export default function createSpellTally(group: SpellGroup): PerTurnTally {
  return createPerTurnTally({
    counts: (e) => e.type === "cast" && spellGroupOf(e.cardTypes) === group,
    cumulative: true,
  });
}

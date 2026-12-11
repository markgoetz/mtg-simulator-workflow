import createPerTurnTally, { type PerTurnTally } from "./createPerTurnTally.js";
import spellGroupOf from "./spellGroupOf.js";

/** Starts an empty tally of the other permanent spells (artifacts, enchantments, planeswalkers, battles) cast by the end of each turn, from any zone. */
export default function createOtherPermanentSpellTally(): PerTurnTally {
  return createPerTurnTally({
    counts: (e) => e.type === "cast" && spellGroupOf(e.cardTypes) === "otherPermanent",
    cumulative: true,
  });
}

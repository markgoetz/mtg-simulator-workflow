import createPerTurnTally, { type PerTurnTally } from "./createPerTurnTally.js";
import spellGroupOf from "./spellGroupOf.js";

/** Starts an empty tally of the creature spells cast by the end of each turn, from any zone. */
export default function createCreatureSpellTally(): PerTurnTally {
  return createPerTurnTally({
    counts: (e) => e.type === "cast" && spellGroupOf(e.cardTypes) === "creature",
    cumulative: true,
  });
}

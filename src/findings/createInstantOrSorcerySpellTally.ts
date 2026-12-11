import createPerTurnTally, { type PerTurnTally } from "./createPerTurnTally.js";
import spellGroupOf from "./spellGroupOf.js";

/** Starts an empty tally of the instant and sorcery spells cast by the end of each turn, from any zone. */
export default function createInstantOrSorcerySpellTally(): PerTurnTally {
  return createPerTurnTally({
    counts: (e) => e.type === "cast" && spellGroupOf(e.cardTypes) === "instantOrSorcery",
    cumulative: true,
  });
}

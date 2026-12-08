import createPerTurnTally, { type PerTurnTally } from "./createPerTurnTally.js";

/** Starts an empty tally of the mana spent on each turn: one for each mana a permanent was tapped to pay. */
export default function createManaSpentTally(): PerTurnTally {
  return createPerTurnTally({ counts: (e) => e.type === "mana-spent", cumulative: false });
}

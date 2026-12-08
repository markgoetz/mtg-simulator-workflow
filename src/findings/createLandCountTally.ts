import createPerTurnTally, { type PerTurnTally } from "./createPerTurnTally.js";

/**
 * Starts an empty tally of the lands that have entered the battlefield by the end of each turn, whether played or put
 * there by a card effect. Nothing in a Game takes a land off the battlefield yet.
 */
export default function createLandCountTally(): PerTurnTally {
  return createPerTurnTally({
    counts: (e) => e.type === "play-land" || (e.type === "put-onto-battlefield" && e.cardTypes.includes("Land")),
    cumulative: true,
  });
}

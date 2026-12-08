import type { GameLog, GameLogEvent } from "../gameLog/index.js";
import checkComparable from "./checkComparable.js";
import setupOf, { type SetupEvent } from "./setupOf.js";
import summarizeCounts, { type CountSummary } from "./summarizeCounts.js";

export interface PerTurnDistribution {
  /** How many Games the distribution covers. */
  games: number;
  /** For each turn from 1 to the Horizon, how the count is spread across the Games. */
  turns: (CountSummary & { turn: number })[];
}

/** Tallies a per-turn count one Game log at a time, keeping only histograms, so no Game logs are held. */
export interface PerTurnTally {
  /** Counts one Game log. Throws, counting nothing, if it does not match the others or its Horizon. */
  add(log: GameLog): void;
  /** The distribution over the Game logs added so far. Throws if there are none. */
  distribution(): PerTurnDistribution;
}

export interface PerTurnMeasure {
  /** Whether an event adds one to the count of its turn. */
  counts: (event: GameLogEvent) => boolean;
  /** Whether each turn's count includes the turns before it. */
  cumulative: boolean;
}

/** The count for each turn of one Game, index 0 being turn 1. */
function countByTurn({ log, setup, counts, cumulative }: PerTurnMeasure & { log: GameLog; setup: SetupEvent }) {
  const totals = Array<number>(setup.horizon).fill(0);
  for (const event of log.events.filter(counts)) {
    if (event.turn < 1 || event.turn > setup.horizon)
      throw new Error(
        `Game ${setup.gameNumber} has a ${event.type} event on turn ${event.turn}, ` +
          `outside its Horizon of ${setup.horizon}`,
      );
    totals[event.turn - 1]!++;
  }
  if (cumulative) for (let i = 1; i < totals.length; i++) totals[i]! += totals[i - 1]!;
  return totals;
}

/** Starts an empty tally of the events the measure counts on each turn, computed from Game logs only. */
export default function createPerTurnTally(measure: PerTurnMeasure): PerTurnTally {
  let first: SetupEvent | undefined;
  let games = 0;
  /** Per turn: for each count, the number of Games that had it. */
  let histograms: Map<number, number>[] = [];

  return {
    add(log) {
      const setup = setupOf(log);
      if (first !== undefined) checkComparable({ first, setup });
      const totals = countByTurn({ ...measure, log, setup });
      if (first === undefined) {
        first = setup;
        histograms = totals.map(() => new Map());
      }
      totals.forEach((total, i) => histograms[i]!.set(total, (histograms[i]!.get(total) ?? 0) + 1));
      games++;
    },

    distribution() {
      if (games === 0) throw new Error("There are no Game logs to summarise");
      return { games, turns: histograms.map((h, i) => ({ turn: i + 1, ...summarizeCounts(h) })) };
    },
  };
}

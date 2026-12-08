import type { GameLog } from "../gameLog/index.js";
import checkComparable from "./checkComparable.js";
import commanderCastTurns from "./commanderCastTurns.js";
import setupOf, { type SetupEvent } from "./setupOf.js";

export interface CommanderCastTurnDistribution {
  commander: string;
  /** How many Games the distribution covers. */
  games: number;
  /** For each turn from 1 to the Horizon, the number of Games in which the commander was first cast that turn. */
  castOnTurn: { turn: number; games: number }[];
  /** The number of Games in which the commander was not cast by the end of the Horizon. */
  notCast: number;
}

/** Counts commander cast turns one Game log at a time, so a Batch never has to hold its Game logs together. */
export interface CommanderCastTurnTally {
  /** Counts one Game log. Throws if it was played to a different Horizon or with different commanders. */
  add(log: GameLog): void;
  /** The distribution over the Game logs added so far. Throws if there are none. */
  distribution(): CommanderCastTurnDistribution[];
}

/** Starts an empty tally of the turn each commander was first cast, computed from Game logs only. */
export default function createCommanderCastTurnTally(): CommanderCastTurnTally {
  let first: SetupEvent | undefined;
  let games = 0;
  /** Per commander, in setup order: Games first cast on each turn (index 0 is turn 1), and Games not cast. */
  let counts: { castOnTurn: number[]; notCast: number }[] = [];

  return {
    add(log) {
      const setup = setupOf(log);
      if (first === undefined) {
        first = setup;
        counts = setup.commanders.map(() => ({ castOnTurn: Array<number>(setup.horizon).fill(0), notCast: 0 }));
      } else checkComparable({ first, setup });

      commanderCastTurns(log).forEach(({ commander, turn }, index) => {
        const count = counts[index]!;
        if (turn === undefined) count.notCast++;
        else if (turn < 1 || turn > setup.horizon)
          throw new Error(
            `Game ${setup.gameNumber} has ${commander} first cast on turn ${turn}, outside its Horizon of ${setup.horizon}`,
          );
        else count.castOnTurn[turn - 1]!++;
      });
      games++;
    },

    distribution() {
      if (first === undefined) throw new Error("There are no Game logs to summarise");
      return first.commanders.map((commander, index) => ({
        commander,
        games,
        castOnTurn: counts[index]!.castOnTurn.map((count, i) => ({ turn: i + 1, games: count })),
        notCast: counts[index]!.notCast,
      }));
    },
  };
}

import type { GameLog } from "../gameLog/index.js";
import createCommanderCastTurnTally, { type CommanderCastTurnDistribution } from "./createCommanderCastTurnTally.js";

/** For each commander, how many Games first cast it on each turn up to the Horizon, computed from the Game logs. */
export default function commanderCastTurnDistribution(gameLogs: GameLog[]): CommanderCastTurnDistribution[] {
  const tally = createCommanderCastTurnTally();
  gameLogs.forEach((log) => tally.add(log));
  return tally.distribution();
}

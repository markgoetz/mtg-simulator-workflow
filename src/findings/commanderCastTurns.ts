import type { GameLog } from "../gameLog/index.js";

export interface CommanderCastTurn {
  commander: string;
  /** The turn the commander was first cast from the command zone; undefined if it was not cast. */
  turn: number | undefined;
}

/** For each commander in a Game log, the turn it was first cast, in the order the Game set them up. */
export default function commanderCastTurns(log: GameLog): CommanderCastTurn[] {
  const setup = log.events.find((e) => e.type === "setup");
  if (setup?.type !== "setup") throw new Error("The Game log has no setup event naming its commanders");
  return setup.commanders.map((commander) => ({
    commander,
    turn: log.events.find((e) => e.type === "cast" && e.from === "command-zone" && e.card === commander)?.turn,
  }));
}

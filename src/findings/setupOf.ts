import type { GameLog, GameLogEvent } from "../gameLog/index.js";

export type SetupEvent = Extract<GameLogEvent, { type: "setup" }>;

/** The setup event of a Game log, which names its commanders and Horizon. */
export default function setupOf(log: GameLog): SetupEvent {
  const setup = log.events.find((e) => e.type === "setup");
  if (setup?.type !== "setup") throw new Error("The Game log has no setup event naming its commanders");
  return setup;
}

import type { GameLog, GameLogEvent } from "../gameLog/index.js";
import commanderCastTurns from "./commanderCastTurns.js";

export interface CommanderCastTurnDistribution {
  commander: string;
  /** How many Games the distribution covers. */
  games: number;
  /** For each turn from 1 to the Horizon, the number of Games in which the commander was first cast that turn. */
  castOnTurn: { turn: number; games: number }[];
  /** The number of Games in which the commander was not cast by the end of the Horizon. */
  notCast: number;
}

type SetupEvent = Extract<GameLogEvent, { type: "setup" }>;

function setupOf(log: GameLog): SetupEvent {
  const setup = log.events.find((e) => e.type === "setup");
  if (setup?.type !== "setup") throw new Error("The Game log has no setup event naming its commanders");
  return setup;
}

/** Checks that every Game log was played to the same Horizon with the same commanders as the first. */
function checkComparable(setups: SetupEvent[]): void {
  const [first, ...rest] = setups;
  for (const setup of rest) {
    if (setup.horizon !== first!.horizon)
      throw new Error(
        `Game ${setup.gameNumber} was played to a Horizon of ${setup.horizon}, ` +
          `but Game ${first!.gameNumber} to a Horizon of ${first!.horizon}`,
      );
    if (setup.commanders.join("\n") !== first!.commanders.join("\n"))
      throw new Error(
        `Game ${setup.gameNumber} has the commanders ${setup.commanders.join(", ")}, ` +
          `but Game ${first!.gameNumber} has ${first!.commanders.join(", ")}`,
      );
  }
}

/** For each commander, how many Games first cast it on each turn up to the Horizon, computed from the Game logs. */
export default function commanderCastTurnDistribution(gameLogs: GameLog[]): CommanderCastTurnDistribution[] {
  if (gameLogs.length === 0) throw new Error("There are no Game logs to summarise");
  const setups = gameLogs.map(setupOf);
  checkComparable(setups);
  const { commanders, horizon } = setups[0]!;
  const castTurns = gameLogs.map(commanderCastTurns);

  return commanders.map((commander, index) => {
    const turns = castTurns.map((perCommander) => perCommander[index]!.turn);
    return {
      commander,
      games: gameLogs.length,
      castOnTurn: Array.from({ length: horizon }, (_, i) => ({
        turn: i + 1,
        games: turns.filter((turn) => turn === i + 1).length,
      })),
      notCast: turns.filter((turn) => turn === undefined).length,
    };
  });
}

import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import formatGameLog from "./formatGameLog.js";
import type GameLog from "./GameLog.js";

export interface WriteGameLogsOptions {
  /** Created if missing. Unless it is being replaced, it must be empty, so the logs of different Batches never mix. */
  directory: string;
  gameLogs: GameLog[];
  /** Delete everything already in the directory first. */
  replaceExisting?: boolean;
}

/** The smallest width for the Game number in a file name, so small Batches still sort well by name. */
const MIN_NUMBER_WIDTH = 3;

function gameNumberOf(log: GameLog): number {
  const setup = log.events.find((e) => e.type === "setup");
  if (setup?.type !== "setup") throw new Error("The Game log has no setup event giving its Game number");
  return setup.gameNumber;
}

/**
 * Writes each Game log as JSON lines to its own file, game-<number>.jsonl, with the Game numbers padded to one width
 * so that the files sort in Game order. Throws if the directory already holds files, unless replacing it.
 */
export default function writeGameLogs({ directory, gameLogs, replaceExisting = false }: WriteGameLogsOptions): void {
  const numbers = gameLogs.map(gameNumberOf);
  if (replaceExisting) rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
  if (readdirSync(directory).length > 0)
    throw new Error(`The Game log directory ${directory} is not empty; remove it or write the Game logs elsewhere`);

  const width = Math.max(MIN_NUMBER_WIDTH, ...numbers.map((n) => String(n).length));
  gameLogs.forEach((log, i) => {
    const file = join(directory, `game-${String(numbers[i]).padStart(width, "0")}.jsonl`);
    writeFileSync(file, `${formatGameLog(log)}\n`);
  });
}

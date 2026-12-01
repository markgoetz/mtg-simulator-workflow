import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import formatGameLog from "./formatGameLog.js";
import type GameLog from "./GameLog.js";

export interface GameLogWriterOptions {
  /** Created if missing. Unless it is being replaced, it must be empty, so the logs of different Batches never mix. */
  directory: string;
  /** How many Games the Batch will play; the file names are padded to the width of this number. */
  games: number;
  /** Delete everything already in the directory first. */
  replaceExisting?: boolean;
}

/** Writes one Game log to its own file. */
export type GameLogWriter = (log: GameLog) => void;

/** The smallest width for the Game number in a file name, so small Batches still sort well by name. */
const MIN_NUMBER_WIDTH = 3;

function gameNumberOf(log: GameLog): number {
  const setup = log.events.find((e) => e.type === "setup");
  if (setup?.type !== "setup") throw new Error("The Game log has no setup event giving its Game number");
  return setup.gameNumber;
}

/** How many of the files in the way an error names before summarising the rest. */
const MAX_NAMED_FILES = 5;

/** Creates the directory, failing clearly if the path is a file. */
function makeDirectory(directory: string): void {
  try {
    mkdirSync(directory, { recursive: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "EEXIST")
      throw new Error(`The Game log directory ${directory} is a file, not a directory`, { cause: error });
    if (code === "ENOTDIR")
      throw new Error(`The Game log directory ${directory} cannot be created: a folder in its path is a file`, {
        cause: error,
      });
    throw error;
  }
}

/** Throws if the directory holds anything but hidden files such as .DS_Store, naming what is in the way. */
function checkEmpty(directory: string): void {
  const files = readdirSync(directory)
    .filter((name) => !name.startsWith("."))
    .sort();
  if (files.length === 0) return;
  const named = files.slice(0, MAX_NAMED_FILES).join(", ");
  const rest = files.length > MAX_NAMED_FILES ? ` and ${files.length - MAX_NAMED_FILES} more` : "";
  throw new Error(
    `The Game log directory ${directory} is not empty (it holds ${named}${rest}); ` +
      "remove it or write the Game logs elsewhere",
  );
}

/**
 * Prepares the directory, before any Game is played, and returns a writer that saves each Game log as soon as it is
 * given: JSON lines in its own file, game-<number>.jsonl, with the Game numbers padded to one width so that the files
 * sort in Game order. Throws if the directory already holds files other than hidden ones, unless replacing it.
 */
export default function createGameLogWriter({
  directory,
  games,
  replaceExisting = false,
}: GameLogWriterOptions): GameLogWriter {
  if (replaceExisting) rmSync(directory, { recursive: true, force: true });
  makeDirectory(directory);
  checkEmpty(directory);

  const width = Math.max(MIN_NUMBER_WIDTH, String(games).length);
  return (log) => {
    const file = join(directory, `game-${String(gameNumberOf(log)).padStart(width, "0")}.jsonl`);
    writeFileSync(file, `${formatGameLog(log)}\n`);
  };
}

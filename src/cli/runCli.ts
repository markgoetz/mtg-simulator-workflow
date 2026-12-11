import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { runBatch } from "../batch/index.js";
import { DEFAULT_CACHE_PATH, loadCardCache, resolveDecklist } from "../cardData/index.js";
import { formatErrorsAsMarkdownTable, validateCommanderRules } from "../commanderRules/index.js";
import { parseDecklist } from "../decklist/index.js";
import { DEFAULT_EFFECTS_DIRECTORY } from "../effectCache/index.js";
import { createCommanderCastTurnTally, formatCommanderCastTurnDistribution } from "../findings/index.js";
import { createGameLogWriter } from "../gameLog/index.js";
import { DEFAULT_TRANSLATOR_MODEL } from "../llmTranslator/index.js";
import defaultLogDirectory from "./defaultLogDirectory.js";
import parseBatchOptions from "./parseBatchOptions.js";
import parsePlayerAgentOption, { DEFAULT_PLAYER_AGENT } from "./parsePlayerAgentOption.js";
import translateDecklist, { type TranslationDeps } from "./translateDecklist.js";

const USAGE =
  "Usage: decklist <decklist-file> [--commander <name>]... [--cards <card-cache-file>] [--seed <n>] [--games <n>] " +
  "[--horizon <n>] [--agent heuristic|scripted] [--logs <directory>] [--effects <directory>] [--translator-model <id>]";

function readDecklistFile(path: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      throw new Error(`Decklist file not found: ${path}`, { cause: error });
    throw error;
  }
}

/** What tests inject in place of the LLM: a fake effect translator, a fake Anthropic client, or a fake environment. */
export type CliDeps = TranslationDeps;

/**
 * Runs the CLI: plays a Batch, writes one Game log per Game, and returns what to print: the Batch summary, a blank
 * line, then the commander cast turn distribution. Throws an Error with a user-facing message on failure.
 */
export default async function runCli(argv: string[], deps: CliDeps = {}): Promise<string> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      commander: { type: "string", multiple: true },
      cards: { type: "string" },
      seed: { type: "string" },
      games: { type: "string" },
      horizon: { type: "string" },
      agent: { type: "string" },
      logs: { type: "string" },
      effects: { type: "string" },
      "translator-model": { type: "string" },
    },
  });
  const [path] = positionals;
  const config = parseBatchOptions(values);
  const agent = values.agent ?? DEFAULT_PLAYER_AGENT;
  const createPlayerAgent = parsePlayerAgentOption(agent);
  if (!path) throw new Error(USAGE);

  const decklist = parseDecklist(readDecklistFile(path), { commanders: values.commander });
  const cardCache = loadCardCache(values.cards ?? DEFAULT_CACHE_PATH);
  const errors = validateCommanderRules(decklist, resolveDecklist(decklist, cardCache));
  if (errors.length > 0) {
    throw new Error(`The Decklist is not valid for Commander:\n\n${formatErrorsAsMarkdownTable(errors)}`);
  }

  // Every card is translated before the results folder is touched, so a translator that fails (no API key, say)
  // leaves the Game logs of an earlier run alone.
  const effects = await translateDecklist({
    resolved: resolveDecklist(decklist, cardCache),
    directory: values.effects ?? DEFAULT_EFFECTS_DIRECTORY,
    model: values["translator-model"] ?? DEFAULT_TRANSLATOR_MODEL,
    deps,
  });

  // The default directory belongs to this Decklist file and seed, so playing them again starts it from scratch; a
  // directory given by --logs is the user's, so it is never emptied. Either is ready before the first Game is played.
  const directory = values.logs ?? defaultLogDirectory({ decklistPath: path, seed: config.seed });
  const writeGameLog = createGameLogWriter({
    directory,
    games: config.games,
    replaceExisting: values.logs === undefined,
  });
  const tally = createCommanderCastTurnTally();
  let written = 0;

  try {
    runBatch({
      decklist,
      config,
      deps: {
        cardCache,
        createPlayerAgent,
        effects,
        onGameLog: (log) => {
          try {
            writeGameLog(log);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            throw new Error(`Game ${written + 1} was played, but its Game log could not be written: ${message}`, {
              cause: error,
            });
          }
          written++;
          tally.add(log);
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const games = written === 1 ? "1 Game" : `${written} Games`;
    const where =
      written === 0
        ? "No Game finished before it, so no Game logs were written"
        : `The Game logs of the ${games} played before it are in ${directory}`;
    throw new Error(`${message}\n${where}`, { cause: error });
  }

  const summary = [
    `Seed: ${config.seed}`,
    `Games: ${config.games}`,
    `Horizon: ${config.horizon}`,
    `Player agent: ${agent}`,
    `Game logs: ${directory}`,
  ];
  const distribution = formatCommanderCastTurnDistribution(tally.distribution());
  return [...summary, "", distribution].join("\n");
}

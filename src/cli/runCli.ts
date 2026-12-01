import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { runBatch } from "../batch/index.js";
import { DEFAULT_CACHE_PATH, loadCardCache, resolveDecklist } from "../cardData/index.js";
import { formatErrorsAsMarkdownTable, validateCommanderRules } from "../commanderRules/index.js";
import { parseDecklist } from "../decklist/index.js";
import { recordedTranslator } from "../effectSchema/index.js";
import { commanderCastTurns } from "../findings/index.js";
import { formatGameLog } from "../gameLog/index.js";
import parseBatchOptions from "./parseBatchOptions.js";
import parsePlayerAgentOption from "./parsePlayerAgentOption.js";

/**
 * Runs the CLI and returns what to print: the Game log, a blank line, then the turn each commander was cast.
 * Throws an Error with a user-facing message on failure. */
export default function runCli(argv: string[]): string {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      commander: { type: "string", multiple: true },
      cards: { type: "string" },
      seed: { type: "string" },
      horizon: { type: "string" },
      agent: { type: "string" },
    },
  });
  const [path] = positionals;
  const batch = parseBatchOptions(values);
  const playerAgent = parsePlayerAgentOption(values.agent);
  if (!path)
    throw new Error(
      "Usage: decklist <decklist-file> [--commander <name>]... [--cards <card-cache-file>] [--seed <n>] [--horizon <n>] [--agent heuristic|scripted]",
    );

  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      throw new Error(`Decklist file not found: ${path}`, { cause: error });
    throw error;
  }

  const decklist = parseDecklist(text, { commanders: values.commander });
  const cardCache = loadCardCache(values.cards ?? DEFAULT_CACHE_PATH);
  const errors = validateCommanderRules(decklist, resolveDecklist(decklist, cardCache));
  if (errors.length > 0) {
    throw new Error(`The Decklist is not valid for Commander:\n\n${formatErrorsAsMarkdownTable(errors)}`);
  }
  // No effect translations yet (the LLM effect translator is #9), so every card is played without an effect.
  const effectTranslator = recordedTranslator({});
  const { gameLogs } = runBatch({ decklist, config: batch, deps: { cardCache, playerAgent, effectTranslator } });
  const log = gameLogs[0]!;
  const castTurns = commanderCastTurns(log).map(({ commander, turn }) =>
    turn === undefined ? `${commander}: not cast` : `${commander}: cast on turn ${turn}`,
  );
  return [formatGameLog(log), "", ...castTurns].join("\n");
}

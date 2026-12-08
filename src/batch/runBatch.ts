import type { CardData, CardCache } from "../cardData/index.js";
import { resolveDecklist } from "../cardData/index.js";
import type { Decklist } from "../decklist/index.js";
import { translateCard, type CardEffects, type EffectTranslator } from "../effectSchema/index.js";
import type { GameLog } from "../gameLog/index.js";
import type { PlayerAgent } from "../playerAgent/index.js";
import playGame from "./playGame.js";
import validateBatchConfig, { MAX_SEED } from "./validateBatchConfig.js";

export interface BatchConfig {
  /** The Batch seed. Game i is seeded with seed + i, wrapping past MAX_SEED to 0. */
  seed: number;
  horizon: number;
  /** How many Games to play. */
  games: number;
}

export interface BatchDeps {
  cardCache: CardCache;
  /** Makes the Player agent for one Game; each Game gets a fresh one, so no agent state carries between Games. */
  createPlayerAgent: () => PlayerAgent;
  /**
   * Receives each Game log as soon as its Game ends, before the next Game starts. The Batch keeps none of them, so
   * its memory does not grow with the number of Games, and the logs of the Games before one that fails are kept.
   */
  onGameLog: (log: GameLog) => void;
  /** Translates each card's oracle text into the effect schema; tests inject recorded translations. */
  effectTranslator: EffectTranslator;
}

export interface RunBatchOptions {
  decklist: Decklist;
  config: BatchConfig;
  deps: BatchDeps;
}

export interface BatchResult {
  /** The Batch seed, which with the Decklist, the Player agent, the Horizon and the number of Games reproduces every Game. */
  seed: number;
}

/** Plays the Batch of Games of a Decklist, handing each Game log to deps.onGameLog as its Game ends. */
export default function runBatch({ decklist, config, deps }: RunBatchOptions): BatchResult {
  validateBatchConfig(config);
  const { commanders, cards } = resolveDecklist(decklist, deps.cardCache);
  const library: CardData[] = cards.flatMap(({ cardData, quantity }) => Array<CardData>(quantity).fill(cardData));
  // Each card is translated once per Batch, not once per Game.
  const effects = new Map<string, CardEffects>();
  for (const card of [...commanders, ...library]) {
    if (!effects.has(card.name)) effects.set(card.name, translateCard({ card, translator: deps.effectTranslator }));
  }

  for (let gameNumber = 1; gameNumber <= config.games; gameNumber++) {
    const seed = (config.seed + gameNumber - 1) % (MAX_SEED + 1);
    let log: GameLog;
    try {
      log = playGame({
        commanders,
        library,
        seed,
        gameNumber,
        horizon: config.horizon,
        effects,
        playerAgent: deps.createPlayerAgent(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Game ${gameNumber} of ${config.games} (seed ${seed}) failed: ${message}`, { cause: error });
    }
    deps.onGameLog(log);
  }
  return { seed: config.seed };
}

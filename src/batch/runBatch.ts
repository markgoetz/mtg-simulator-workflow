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
  /** One Game log per Game, in the order the Games were played. */
  gameLogs: GameLog[];
}

/** Plays the Batch of Games of a Decklist and returns their Game logs. */
export default function runBatch({ decklist, config, deps }: RunBatchOptions): BatchResult {
  validateBatchConfig(config);
  const { commanders, cards } = resolveDecklist(decklist, deps.cardCache);
  const library: CardData[] = cards.flatMap(({ cardData, quantity }) => Array<CardData>(quantity).fill(cardData));
  // Each card is translated once per Batch, not once per Game.
  const effects = new Map<string, CardEffects>();
  for (const card of [...commanders, ...library]) {
    if (!effects.has(card.name)) effects.set(card.name, translateCard({ card, translator: deps.effectTranslator }));
  }

  const gameLogs = Array.from({ length: config.games }, (_, game) => {
    const seed = (config.seed + game) % (MAX_SEED + 1);
    try {
      return playGame({
        commanders,
        library,
        seed,
        horizon: config.horizon,
        effects,
        playerAgent: deps.createPlayerAgent(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Game ${game + 1} of ${config.games} (seed ${seed}) failed: ${message}`, { cause: error });
    }
  });
  return { seed: config.seed, gameLogs };
}

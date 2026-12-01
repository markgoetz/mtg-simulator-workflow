import type { BatchConfig } from "./runBatch.js";

/** The largest seed the shuffle's 32-bit state can hold. */
export const MAX_SEED = 4294967295;

/** One Game per seed: beyond this the Game seeds, and so the Games, would repeat. It is also the longest array allowed. */
export const MAX_GAMES = MAX_SEED;

/** Throws an Error with a user-facing message if the Batch configuration is unusable. */
export default function validateBatchConfig({ seed, horizon, games }: BatchConfig): void {
  if (!Number.isInteger(seed) || seed < 0 || seed > MAX_SEED)
    throw new Error(`seed must be an integer from 0 to ${MAX_SEED}, got ${seed}`);
  if (!Number.isInteger(horizon) || horizon < 1) throw new Error(`horizon must be a positive integer, got ${horizon}`);
  if (!Number.isInteger(games) || games < 1 || games > MAX_GAMES)
    throw new Error(`games must be an integer from 1 to ${MAX_GAMES}, got ${games}`);
}

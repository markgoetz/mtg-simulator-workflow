import { randomInt } from "node:crypto";
import { MAX_GAMES, MAX_SEED, type BatchConfig } from "../batch/index.js";

export const DEFAULT_HORIZON = 6;
export const DEFAULT_GAMES = 100;

interface IntegerOption {
  option: string;
  text: string;
  rule: string;
  min: number;
  max: number;
}

function parseInteger({ option, text, rule, min, max }: IntegerOption): number {
  const value = /^\d+$/.test(text) ? Number(text) : Number.NaN;
  if (!(value >= min && value <= max)) throw new Error(`--${option} must be ${rule}, got "${text}"`);
  return value;
}

/** Reads --seed, --horizon and --games. A missing seed is chosen at random; the CLI prints it. */
export default function parseBatchOptions(options: { seed?: string; horizon?: string; games?: string }): BatchConfig {
  return {
    seed:
      options.seed === undefined
        ? randomInt(MAX_SEED + 1)
        : parseInteger({
            option: "seed",
            text: options.seed,
            rule: `an integer from 0 to ${MAX_SEED}`,
            min: 0,
            max: MAX_SEED,
          }),
    horizon:
      options.horizon === undefined
        ? DEFAULT_HORIZON
        : parseInteger({
            option: "horizon",
            text: options.horizon,
            rule: "a positive integer",
            min: 1,
            max: Number.MAX_SAFE_INTEGER,
          }),
    games:
      options.games === undefined
        ? DEFAULT_GAMES
        : parseInteger({
            option: "games",
            text: options.games,
            rule: `an integer from 1 to ${MAX_GAMES}`,
            min: 1,
            max: MAX_GAMES,
          }),
  };
}

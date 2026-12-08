import type { CardData } from "../cardData/index.js";
import type GameOptions from "./GameOptions.js";
import recordCardEffects from "./recordCardEffects.js";

/** Records the setup, the unsupported and opponent-facing cards, and the shuffled library, before the opening hand. */
export default function recordGameStart({ options, library }: { options: GameOptions; library: readonly CardData[] }) {
  const { commanders, seed, gameNumber, horizon, recorder } = options;
  recorder.record({ type: "setup", turn: 0, commanders: commanders.map((c) => c.name), seed, gameNumber, horizon });
  recordCardEffects(options.effects, recorder);
  recorder.record({ type: "shuffle", turn: 0, library: library.map((c) => c.name) });
}

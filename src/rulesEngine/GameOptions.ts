import type { CardData } from "../cardData/index.js";
import type { CardEffects } from "../effectSchema/index.js";
import type { GameLogRecorder } from "../gameLog/index.js";

/** What a Game is played with. */
export default interface GameOptions {
  commanders: CardData[];
  /** The cards to shuffle into the library, commanders excluded. */
  library: CardData[];
  seed: number;
  /** The Game's place in its Batch, counting from 1. */
  gameNumber: number;
  horizon: number;
  recorder: GameLogRecorder;
  /** Each card's translated effect, by name. A card missing from it is played without an effect. */
  effects: ReadonlyMap<string, CardEffects>;
}

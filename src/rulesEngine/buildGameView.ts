import type { CardData } from "../cardData/index.js";
import type { GameView } from "../gameView/index.js";
import castableCards from "./castableCards.js";
import type { CastingCost } from "./castingCost.js";
import type CommandZone from "./CommandZone.js";
import type Permanent from "./Permanent.js";

interface GameViewRequest {
  turn: number;
  horizon: number;
  hand: readonly CardData[];
  battlefield: readonly Permanent[];
  commandZone: CommandZone;
  librarySize: number;
  mulligansTaken: number;
  landPlayed: boolean;
  castingCost: (name: string) => CastingCost;
  isSick: (permanent: Permanent) => boolean;
}

/** What a Player agent may see of a Game: its zones, what it can cast now, and whether the land drop is used. */
export default function buildGameView(request: GameViewRequest): GameView {
  const { turn, horizon, hand, battlefield, commandZone, librarySize, mulligansTaken, landPlayed } = request;
  return {
    turn,
    horizon,
    hand: [...hand],
    battlefield: battlefield.map((p) => ({ card: p.card, tapped: p.tapped, summoningSick: request.isSick(p) })),
    commandZone: commandZone.cards.map((card) => ({ card, tax: commandZone.tax(card) })),
    castable: castableCards({ cards: [...hand, ...commandZone.cards], castingCost: request.castingCost }),
    librarySize,
    mulligansTaken,
    landPlayed,
  };
}

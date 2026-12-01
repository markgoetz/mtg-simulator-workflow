import type { CardData } from "../cardData/index.js";

/** A card the player has played onto the battlefield. */
export interface PermanentView {
  card: CardData;
  tapped: boolean;
  /** A creature that entered this turn cannot attack or use tap abilities. */
  summoningSick: boolean;
}

/** A commander in the command zone, with the commander tax its next cast adds as generic mana. */
export interface CommanderView {
  card: CardData;
  tax: number;
}

/** A card in hand or the command zone that untapped lands can pay for now. */
export interface CastableView {
  card: CardData;
  /** The mana the cast would take now: the printed cost plus commander tax, with X as 0. Not the card's mana value. */
  manaToPay: number;
}

/** What a Player agent may see of a Game at a decision. The rules engine builds it. */
export default interface GameView {
  turn: number;
  horizon: number;
  hand: readonly CardData[];
  battlefield: readonly PermanentView[];
  /** The commanders in the command zone now; a commander on the battlefield is not listed. */
  commandZone: readonly CommanderView[];
  /** The cards the rules engine would let the player cast now, in hand order and then command zone order. */
  castable: readonly CastableView[];
  librarySize: number;
  /** Mulligans taken so far this Game. */
  mulligansTaken: number;
  /** Whether this turn's land drop has been used. */
  landPlayed: boolean;
}

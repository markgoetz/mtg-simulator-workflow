import type { CardData } from "../cardData/index.js";
import type { CastableView } from "../gameView/index.js";
import type { CastingCost } from "./castingCost.js";
import CastingError from "./CastingError.js";

interface CastableRequest {
  /** The cards in hand, then the commanders in the command zone. */
  cards: readonly CardData[];
  castingCost: (name: string) => CastingCost;
}

/** The cards the rules engine would let the player cast now, with the mana each would take, in the order given. */
export default function castableCards({ cards, castingCost }: CastableRequest): CastableView[] {
  return cards.flatMap((card) => {
    try {
      return [{ card, manaToPay: castingCost(card.name).payments.length }];
    } catch (error) {
      if (error instanceof CastingError) return [];
      throw error;
    }
  });
}

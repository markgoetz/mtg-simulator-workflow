import { manaValue } from "../cardData/index.js";
import type { GameLogEventBody } from "../gameLog/index.js";
import cardTypes from "./cardTypes.js";
import type { CastingCost } from "./castingCost.js";
import isPermanent from "./isPermanent.js";

/** The Game log event for a card that has just been cast. Its mana value is the printed cost's, without tax. */
export default function castEvent({ turn, casting }: { turn: number; casting: CastingCost }): GameLogEventBody {
  const { card, fromHand, manaCost, tax } = casting;
  const from = fromHand ? { from: "hand" as const } : { from: "command-zone" as const, commanderTax: tax };
  return {
    type: "cast",
    turn,
    card: card.name,
    manaCost,
    manaValue: manaValue(manaCost),
    cardTypes: cardTypes(card),
    destination: isPermanent(card) ? "battlefield" : "graveyard",
    ...from,
  };
}

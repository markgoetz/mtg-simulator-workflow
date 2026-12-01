import type { CardData } from "../cardData/index.js";
import CastingError from "./CastingError.js";
import type CommandZone from "./CommandZone.js";
import hasType from "./hasType.js";
import parseManaCost, { type ManaCost } from "./parseManaCost.js";
import type { ManaPayment } from "./payManaCost.js";
import type Permanent from "./Permanent.js";
import payWithLands from "./payWithLands.js";

export interface CastingZones {
  hand: readonly CardData[];
  commandZone: CommandZone;
  battlefield: readonly Permanent[];
  commanderColours: readonly string[];
}

/** How a card would be cast now: where from, the commander tax added, and the untapped lands that would pay. */
export interface CastingCost {
  card: CardData;
  fromHand: boolean;
  manaCost: string;
  /** The generic mana added by commander tax; 0 for a card cast from hand. */
  tax: number;
  payments: ManaPayment<Permanent>[];
}

/** A mana symbol the engine does not support makes the card uncastable rather than ending the Game. */
function parseCost(manaCost: string, name: string): ManaCost {
  try {
    return parseManaCost({ manaCost, cardName: name });
  } catch (error) {
    throw new CastingError((error as Error).message, { cause: error });
  }
}

/**
 * Works out how a card in hand, or a commander in the command zone, would be paid for with untapped lands.
 * Throws a CastingError saying why if it cannot be cast now. Nothing is tapped.
 */
export default function castingCost(name: string, zones: CastingZones): CastingCost {
  const fromHand = zones.hand.find((c) => c.name === name);
  const card = fromHand ?? zones.commandZone.find(name);
  if (!card) throw new CastingError(`${name} is not in hand or the command zone`);
  if (hasType(card, "Land")) throw new CastingError(`${name} is a land, so it is played rather than cast`);
  const manaCost = card.faces[0]?.manaCost ?? card.manaCost;
  if (manaCost === "") throw new CastingError(`${name} has no mana cost`);
  const tax = fromHand ? 0 : zones.commandZone.tax(card);
  const cost = parseCost(manaCost, name);
  cost.generic += tax;
  const payments = payWithLands({ cost, battlefield: zones.battlefield, commanderColours: zones.commanderColours });
  const taxText = tax > 0 ? ` plus {${tax}} commander tax` : "";
  if (!payments) throw new CastingError(`cannot pay ${manaCost}${taxText}`);
  return { card, fromHand: fromHand !== undefined, manaCost, tax, payments };
}

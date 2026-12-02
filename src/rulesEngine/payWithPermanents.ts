import type { CardEffects, ManaOption } from "../effectSchema/index.js";
import hasType from "./hasType.js";
import landMana from "./landMana.js";
import type { ManaCost } from "./parseManaCost.js";
import payManaCost, { type ManaPayment, type ManaSource } from "./payManaCost.js";
import type Permanent from "./Permanent.js";

const ANY_COLOR = ["W", "U", "B", "R", "G"];

export interface PermanentPaymentRequest {
  cost: ManaCost;
  battlefield: readonly Permanent[];
  commanderColours: readonly string[];
  /** Each card's effect, by name. */
  effects: ReadonlyMap<string, CardEffects>;
  /** Whether a permanent has summoning sickness, so cannot tap for mana. */
  isSick: (permanent: Permanent) => boolean;
}

/** The colours one mana of this kind can be. "Any color in your commander's color identity" is none without one. */
function manaColours(option: ManaOption, commanderColours: readonly string[]): string[] {
  if (Array.isArray(option)) return [...option];
  if (option === "any-color") return ANY_COLOR;
  if (option === "commander-identity") return [...commanderColours];
  return [option];
}

/**
 * The mana a permanent adds when tapped, one entry per mana: from its effect description when it has one,
 * otherwise read from a land's oracle text. A permanent with neither adds none.
 */
function permanentMana({ card }: Permanent, request: PermanentPaymentRequest): string[][] {
  const effects = request.effects.get(card.name);
  if (effects?.status === "supported") {
    const colours = effects.description.tapForMana.map((option) => manaColours(option, request.commanderColours));
    return colours.filter((options) => options.length > 0);
  }
  if (effects?.status === "unsupported" || !hasType(card, "Land")) return [];
  const mana = landMana(card, request.commanderColours);
  return mana.length > 0 ? [mana] : [];
}

/** Chooses untapped permanents on the battlefield to pay a cost; undefined if they cannot. Nothing is tapped yet. */
export default function payWithPermanents(request: PermanentPaymentRequest): ManaPayment<Permanent>[] | undefined {
  const sources: ManaSource<Permanent>[] = request.battlefield
    .filter((permanent) => !permanent.tapped && !request.isSick(permanent))
    .flatMap((permanent) => permanentMana(permanent, request).map((options) => ({ source: permanent, options })));
  return payManaCost(request.cost, sources);
}

import type EffectDescription from "./EffectDescription.js";

/** Why a translated card is an unsupported card. A card missing from the card cache is reported elsewhere. */
export type UnsupportedReason = "does not fit the schema" | "translation failed validation";

/**
 * What the rules engine knows of a card's effect: a description it can execute, a reason it must not play the card,
 * or no translation at all, in which case the card is played without an effect.
 */
export type CardEffects =
  | { status: "supported"; description: EffectDescription }
  | { status: "unsupported"; reason: UnsupportedReason; detail: string }
  | { status: "untranslated" };

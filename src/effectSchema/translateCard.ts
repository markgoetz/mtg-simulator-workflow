import type { CardData } from "../cardData/index.js";
import type EffectDescription from "./EffectDescription.js";
import type EffectTranslator from "./EffectTranslator.js";
import validateTranslation from "./validateTranslation.js";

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

interface TranslateCardRequest {
  card: CardData;
  translator: EffectTranslator;
}

/** Translates a card and validates the translation, so the rules engine only ever sees a valid description. */
export default function translateCard({ card, translator }: TranslateCardRequest): CardEffects {
  const raw = translator.translate(card);
  if (raw === undefined) return { status: "untranslated" };
  const result = validateTranslation(raw);
  if (!result.valid) {
    return { status: "unsupported", reason: "translation failed validation", detail: result.errors.join("; ") };
  }
  const { translation } = result;
  if (!translation.fits) return { status: "unsupported", reason: "does not fit the schema", detail: translation.why };
  return { status: "supported", description: translation.description };
}

import type { CardData } from "../cardData/index.js";
import type { CardEffects } from "./CardEffects.js";
import type EffectTranslator from "./EffectTranslator.js";
import validateTranslation from "./validateTranslation.js";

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

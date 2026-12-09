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
  const { faces } = result.translation;
  if (faces.length !== card.faces.length) {
    const detail = `the translation has ${faces.length} faces but the card has ${card.faces.length}`;
    return { status: "unsupported", reason: "translation failed validation", detail };
  }
  // The rules engine plays the front face; the other faces wait for #55.
  const front = faces[0]!;
  if (!front.fits) return { status: "unsupported", reason: "does not fit the schema", detail: front.why };
  return { status: "supported", description: front.description };
}

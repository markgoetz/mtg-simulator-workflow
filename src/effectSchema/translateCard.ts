import type { CardData } from "../cardData/index.js";
import type { CardEffects } from "./CardEffects.js";
import type EffectTranslation from "./EffectTranslation.js";

interface TranslateCardRequest {
  card: CardData;
  /** What an effect translator returned for the card; undefined if it had no translation. */
  translation: EffectTranslation | undefined;
}

/** Turns a card's translation into the effects the rules engine plays: the front face's, if it fits. */
export default function translateCard({ card, translation }: TranslateCardRequest): CardEffects {
  if (translation === undefined) return { status: "untranslated" };
  const { faces } = translation;
  if (faces.length !== card.faces.length) {
    const detail = `the translation has ${faces.length} faces but the card has ${card.faces.length}`;
    return { status: "unsupported", reason: "translation failed validation", detail };
  }
  // The rules engine plays the front face; the other faces wait for #55.
  const front = faces[0]!;
  if (!front.fits) return { status: "unsupported", reason: "does not fit the schema", detail: front.why };
  return { status: "supported", description: front.description };
}

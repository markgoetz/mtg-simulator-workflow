import type { CardData } from "../cardData/index.js";
import type EffectTranslation from "./EffectTranslation.js";

/**
 * Translates a card's oracle text into the effect schema (ADR 0001). Injected into a Batch, so tests use recorded
 * translations and never call an LLM. A translator checks its own output (see `parseTranslation`): it rejects with an
 * `InvalidTranslationError` when the output does not match the schema, and with any other error when it cannot
 * translate at all (for example, the LLM API is down). Resolves to undefined when it has no translation for the card.
 */
export default interface EffectTranslator {
  translate(card: CardData): Promise<EffectTranslation | undefined>;
}

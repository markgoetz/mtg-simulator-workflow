import type { CardData } from "../cardData/index.js";

/**
 * Translates a card's oracle text into the effect schema (ADR 0001). Injected into a Batch, so tests use recorded
 * translations and never call an LLM. Its output is unchecked: `translateCard` validates it before the rules engine
 * sees it. Returns undefined when it has no translation for the card.
 */
export default interface EffectTranslator {
  translate(card: CardData): unknown;
}

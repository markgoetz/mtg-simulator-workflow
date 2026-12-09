import type { CardData } from "../cardData/index.js";

/**
 * Translates a card's oracle text into the effect schema (ADR 0001). Injected into a Batch, so tests use recorded
 * translations and never call an LLM. Its output is unchecked: `translateCard` validates it before the rules engine
 * sees it. Resolves to undefined when it has no translation for the card; rejects when it cannot translate at all
 * (for example, the LLM API is down).
 */
export default interface EffectTranslator {
  translate(card: CardData): Promise<unknown>;
}

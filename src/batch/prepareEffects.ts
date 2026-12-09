import type { ResolvedDecklist } from "../cardData/index.js";
import {
  InvalidTranslationError,
  translateCard,
  type CardEffects,
  type EffectTranslator,
} from "../effectSchema/index.js";

interface PrepareEffectsOptions {
  resolved: ResolvedDecklist;
  translator: EffectTranslator;
}

/**
 * Translates every card of the Decklist, once each, before any Game is played or any Game log directory is touched,
 * so a translator that fails leaves earlier results alone. A card whose translation does not match the schema is
 * unsupported; any other translator failure rejects, naming the card.
 */
export default async function prepareEffects({
  resolved,
  translator,
}: PrepareEffectsOptions): Promise<Map<string, CardEffects>> {
  const effects = new Map<string, CardEffects>();
  for (const card of [...resolved.commanders, ...resolved.cards.map(({ cardData }) => cardData)]) {
    if (effects.has(card.name)) continue;
    try {
      effects.set(card.name, translateCard({ card, translation: await translator.translate(card) }));
    } catch (error) {
      if (error instanceof InvalidTranslationError) {
        effects.set(card.name, {
          status: "unsupported",
          reason: "translation failed validation",
          detail: error.message,
        });
        continue;
      }
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Translating ${card.name} failed: ${message}`, { cause: error });
    }
  }
  return effects;
}

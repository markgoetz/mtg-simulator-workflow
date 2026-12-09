import type { ResolvedDecklist } from "../cardData/index.js";
import { translateCard, type CardEffects, type EffectTranslator } from "../effectSchema/index.js";

interface PrepareEffectsOptions {
  resolved: ResolvedDecklist;
  translator: EffectTranslator;
}

/**
 * Translates every card of the Decklist, once each, before any Game is played or any Game log directory is touched,
 * so a translator that fails leaves earlier results alone. Rejects, naming the card, if the translator fails.
 */
export default async function prepareEffects({
  resolved,
  translator,
}: PrepareEffectsOptions): Promise<Map<string, CardEffects>> {
  const effects = new Map<string, CardEffects>();
  for (const card of [...resolved.commanders, ...resolved.cards.map(({ cardData }) => cardData)]) {
    if (effects.has(card.name)) continue;
    let raw: unknown;
    try {
      raw = await translator.translate(card);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Translating ${card.name} failed: ${message}`, { cause: error });
    }
    effects.set(card.name, translateCard({ card, raw }));
  }
  return effects;
}

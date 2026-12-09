import type EffectTranslator from "./EffectTranslator.js";
import parseTranslation from "./parseTranslation.js";

/**
 * An effect translator that replays translations recorded earlier, by card name. It never calls an LLM. Like every
 * translator, it throws an `InvalidTranslationError` for a recording that does not match the effect schema.
 */
export default function recordedTranslator(recordings: Readonly<Record<string, unknown>>): EffectTranslator {
  return {
    translate: (card) =>
      new Promise((resolve) => {
        resolve(Object.hasOwn(recordings, card.name) ? parseTranslation(recordings[card.name]) : undefined);
      }),
  };
}

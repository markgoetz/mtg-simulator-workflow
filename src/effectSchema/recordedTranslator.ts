import type EffectTranslator from "./EffectTranslator.js";

/** An effect translator that replays translations recorded earlier, by card name. It never calls an LLM. */
export default function recordedTranslator(recordings: Readonly<Record<string, unknown>>): EffectTranslator {
  return {
    translate: (card) => Promise.resolve(Object.hasOwn(recordings, card.name) ? recordings[card.name] : undefined),
  };
}

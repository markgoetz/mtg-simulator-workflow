import InvalidTranslationError from "./InvalidTranslationError.js";
import type EffectTranslation from "./EffectTranslation.js";
import validateTranslation from "./validateTranslation.js";

/** Checks unchecked output (an LLM answer, a recorded translation) against the effect schema; throws if it does not match. */
export default function parseTranslation(value: unknown): EffectTranslation {
  const result = validateTranslation(value);
  if (!result.valid) throw new InvalidTranslationError(result.errors);
  return result.translation;
}

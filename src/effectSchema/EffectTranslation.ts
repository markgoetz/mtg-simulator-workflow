import type EffectDescription from "./EffectDescription.js";

/**
 * A card's oracle text translated into the effect schema: either a description the rules engine can execute,
 * or a statement that the effect does not fit the schema, saying why.
 */
type EffectTranslation = { fits: true; description: EffectDescription } | { fits: false; why: string };

export default EffectTranslation;

import type EffectDescription from "./EffectDescription.js";

/** One face of a card's oracle text in the effect schema: a description the rules engine can execute, or why the face does not fit. */
export type FaceTranslation = { fits: true; description: EffectDescription } | { fits: false; why: string };

/**
 * A card's oracle text translated into the effect schema (ADR 0001): one translation per face, in the order of
 * `CardData.faces`. The rules engine plays the front face; the other faces are kept for later (#55).
 */
interface EffectTranslation {
  faces: FaceTranslation[];
}

export default EffectTranslation;

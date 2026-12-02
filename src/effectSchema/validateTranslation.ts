import checkEffect from "./checkEffect.js";
import type { ManaSymbol } from "./EffectDescription.js";
import type EffectTranslation from "./EffectTranslation.js";
import quoteAll from "./quoteAll.js";
import SchemaErrors from "./SchemaErrors.js";

export type TranslationValidation =
  { valid: true; translation: EffectTranslation } | { valid: false; errors: string[] };

const MANA_SYMBOLS: readonly ManaSymbol[] = ["W", "U", "B", "R", "G", "C"];
const MANA_WORDS = ["any-color", "commander-identity"];
const DESCRIPTION_KEYS = ["onResolve", "tapForMana", "entersTapped", "opponentFacing"];

function isManaOption(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0 && value.every((v) => MANA_SYMBOLS.includes(v as ManaSymbol));
  return MANA_SYMBOLS.includes(value as ManaSymbol) || MANA_WORDS.includes(value as string);
}

function checkDescription(value: unknown, errors: SchemaErrors): void {
  if (!errors.object(value, "description")) return;
  errors.knownKeys({ value, allowed: DESCRIPTION_KEYS, owner: "description" });
  const { onResolve, tapForMana, entersTapped, opponentFacing } = value;
  if (errors.array(onResolve, "description.onResolve")) {
    onResolve.forEach((effect, i) => checkEffect({ value: effect, path: `description.onResolve[${i}]`, errors }));
  }
  if (errors.array(tapForMana, "description.tapForMana")) {
    const allowed = `${quoteAll([...MANA_SYMBOLS, ...MANA_WORDS])} or a non-empty array of mana symbols`;
    tapForMana.forEach((mana, i) => {
      if (!isManaOption(mana)) errors.add(`description.tapForMana[${i}] must be one of ${allowed}`);
    });
  }
  errors.boolean(entersTapped, "description.entersTapped");
  if (errors.array(opponentFacing, "description.opponentFacing")) {
    opponentFacing.forEach((part, i) => errors.nonEmptyString(part, `description.opponentFacing[${i}]`));
  }
}

/**
 * Checks that an effect translator's output fits the effect schema exactly (ADR 0001). A wrong translation is
 * worse than an unsupported card, so unknown keys and values are errors. Returns every error, each naming its path.
 */
export default function validateTranslation(value: unknown): TranslationValidation {
  const errors = new SchemaErrors();
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { valid: false, errors: ["the translation must be an object"] };
  }
  const translation = value as Record<string, unknown>;
  if (translation.fits === true) {
    errors.knownKeys({ value: translation, allowed: ["fits", "description"], owner: "the translation" });
    checkDescription(translation.description, errors);
  } else if (translation.fits === false) {
    errors.knownKeys({ value: translation, allowed: ["fits", "why"], owner: "the translation" });
    errors.nonEmptyString(translation.why, "why");
  } else {
    errors.add("fits must be true or false");
  }
  if (errors.list.length > 0) return { valid: false, errors: errors.list };
  return { valid: true, translation: value as EffectTranslation };
}

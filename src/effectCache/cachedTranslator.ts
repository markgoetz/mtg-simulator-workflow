import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  effectSchemaVersion,
  InvalidTranslationError,
  type EffectTranslation,
  type EffectTranslator,
} from "../effectSchema/index.js";
import cacheFileName from "./cacheFileName.js";
import readCachedTranslation from "./readCachedTranslation.js";

/** The directory of the committed cache: one JSON file per card (ADR 0001). */
export const DEFAULT_EFFECTS_DIRECTORY = "data/effects";

interface CachedTranslatorOptions {
  /** Asked for every card the cache has no fresh file for. */
  translator: EffectTranslator;
  directory: string;
}

/**
 * Puts a file cache in front of an effect translator. A card is translated once: its valid translation, including
 * one saying the card does not fit, is written to a file and reused until the card's oracle text or the schema
 * version changes. A translator that rejects with an `InvalidTranslationError` is asked once more; if it fails again
 * the error is passed on and nothing is written, so the card is unsupported. A translator that fails in any other way
 * fails the call; files already written stay.
 */
export default function cachedTranslator({ translator, directory }: CachedTranslatorOptions): EffectTranslator {
  return {
    async translate(card) {
      const file = join(directory, cacheFileName(card.name));
      const cached = readCachedTranslation({ file, card });
      if (cached) return cached;

      for (let attempt = 1; ; attempt++) {
        let translation: EffectTranslation | undefined;
        try {
          translation = await translator.translate(card);
        } catch (error) {
          if (error instanceof InvalidTranslationError && attempt < 2) continue;
          throw error;
        }
        if (translation === undefined) return undefined;
        const stored: EffectTranslation & { schemaVersion: number; oracleText: string } = {
          schemaVersion: effectSchemaVersion,
          oracleText: card.oracleText,
          ...translation,
        };
        mkdirSync(directory, { recursive: true });
        writeFileSync(file, `${JSON.stringify(stored, null, 2)}\n`);
        return translation;
      }
    },
  };
}

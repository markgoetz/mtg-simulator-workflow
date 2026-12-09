import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  effectSchemaVersion,
  validateTranslation,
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
 * version changes. An invalid translation is asked for once more, then handed on unchecked and not written, so
 * `translateCard` marks the card unsupported. A translator that fails fails the call; files already written stay.
 */
export default function cachedTranslator({ translator, directory }: CachedTranslatorOptions): EffectTranslator {
  return {
    async translate(card) {
      const file = join(directory, cacheFileName(card.name));
      const cached = readCachedTranslation({ file, card });
      if (cached) return cached;

      let raw: unknown;
      for (let attempt = 1; attempt <= 2; attempt++) {
        raw = await translator.translate(card);
        if (raw === undefined) return undefined;
        const result = validateTranslation(raw);
        if (result.valid) {
          const stored: EffectTranslation & { schemaVersion: number; oracleText: string } = {
            schemaVersion: effectSchemaVersion,
            oracleText: card.oracleText,
            ...result.translation,
          };
          mkdirSync(directory, { recursive: true });
          writeFileSync(file, `${JSON.stringify(stored, null, 2)}\n`);
          return result.translation;
        }
      }
      return raw;
    },
  };
}

import { readFileSync } from "node:fs";
import type { CardData } from "../cardData/index.js";
import { effectSchemaVersion, validateTranslation, type EffectTranslation } from "../effectSchema/index.js";

/**
 * The translation stored in a cache file, or undefined if the file is missing, unreadable, invalid, or stale: made
 * for other oracle text or under another schema version. A model change does not make a file stale.
 */
export default function readCachedTranslation({
  file,
  card,
}: {
  file: string;
  card: CardData;
}): EffectTranslation | undefined {
  let stored: unknown;
  try {
    stored = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
  if (typeof stored !== "object" || stored === null) return undefined;
  const { schemaVersion, oracleText, faces } = stored as Record<string, unknown>;
  if (schemaVersion !== effectSchemaVersion || oracleText !== card.oracleText) return undefined;
  const result = validateTranslation({ faces });
  return result.valid ? result.translation : undefined;
}

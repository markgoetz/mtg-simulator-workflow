import { join } from "node:path";
import type { ResolvedDecklist } from "../cardData/index.js";
import cacheFileName from "./cacheFileName.js";
import readCachedTranslation from "./readCachedTranslation.js";

interface FindStaleTranslationsOptions {
  resolved: ResolvedDecklist;
  directory: string;
}

/**
 * The names of the Decklist's cards that have no fresh cache file: missing, unreadable, invalid, or made for other
 * oracle text or another schema version. Each card is listed once, in Decklist order. It asks `cachedTranslator`'s
 * own question without translating anything, so the CLI can tell how many cards need an LLM before it calls one.
 */
export default function findStaleTranslations({ resolved, directory }: FindStaleTranslationsOptions): string[] {
  const seen = new Set<string>();
  const stale: string[] = [];
  for (const card of [...resolved.commanders, ...resolved.cards.map(({ cardData }) => cardData)]) {
    if (seen.has(card.name)) continue;
    seen.add(card.name);
    const file = join(directory, cacheFileName(card.name));
    if (readCachedTranslation({ file, card }) === undefined) stale.push(card.name);
  }
  return stale;
}

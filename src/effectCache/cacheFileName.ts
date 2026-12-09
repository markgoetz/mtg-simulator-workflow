import { normalizeCardName } from "../cardData/index.js";

/** The name of the file holding a card's cached translation: its normalized name with words joined by hyphens. */
export default function cacheFileName(cardName: string): string {
  return `${normalizeCardName(cardName).replace(/ /g, "-")}.json`;
}

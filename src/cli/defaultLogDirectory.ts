import { join } from "node:path";

export interface DefaultLogDirectoryOptions {
  /** The commanders' names, in Decklist order. */
  commanders: string[];
  seed: number;
}

/** A name in lower case with accents and apostrophes dropped, Æ as "ae", and any other run of symbols as one hyphen. */
function slug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/æ/gi, "ae")
    .replace(/['’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Where the CLI writes a Batch's Game logs when --logs is not given: runs/<commanders>/seed-<seed>. */
export default function defaultLogDirectory({ commanders, seed }: DefaultLogDirectoryOptions): string {
  return join("runs", commanders.map(slug).join("-and-"), `seed-${seed}`);
}

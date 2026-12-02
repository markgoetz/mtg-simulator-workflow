import { basename, extname, join } from "node:path";

export interface DefaultLogDirectoryOptions {
  /** The path of the Decklist file, as given on the command line. */
  decklistPath: string;
  seed: number;
}

/** Used when the Decklist file name has no letters or digits, so the folder never collapses into results/ itself. */
const FALLBACK_NAME = "decklist";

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

/**
 * Where the CLI writes a Batch's Game logs when --logs is not given: results/<decklist>/seed-<seed>/gamelogs, named after the
 * Decklist file without its folders or extension.
 */
export default function defaultLogDirectory({ decklistPath, seed }: DefaultLogDirectoryOptions): string {
  const name = basename(decklistPath, extname(decklistPath));
  return join("results", slug(name) || FALLBACK_NAME, `seed-${seed}`, "gamelogs");
}

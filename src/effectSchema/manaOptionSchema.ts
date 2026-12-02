import { z } from "zod";

const MANA_ERROR =
  'must be one of "W", "U", "B", "R", "G", "C", "any-color", "commander-identity" or a non-empty array of mana symbols';

const manaSymbol = z.enum(["W", "U", "B", "R", "G", "C"]);

/** One mana a permanent adds when tapped: a symbol, a non-empty choice of symbols, or a mana word. */
const manaOptionSchema = z.union(
  [manaSymbol, z.enum(["any-color", "commander-identity"]), z.array(manaSymbol).min(1, MANA_ERROR)],
  {
    error: MANA_ERROR,
  },
);

export default manaOptionSchema;

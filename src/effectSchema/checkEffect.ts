import type { CardFilter, Effect } from "./EffectDescription.js";
import type SchemaErrors from "./SchemaErrors.js";

const EFFECT_TYPES: readonly Effect["type"][] = ["draw", "search-library", "put-onto-battlefield"];
const CARD_FILTERS: readonly CardFilter[] = ["land", "basic-land"];
const ZONES = ["hand", "battlefield"] as const;

/** The keys each effect type has, besides `type`. */
const EFFECT_KEYS: Record<Effect["type"], readonly string[]> = {
  draw: ["count"],
  "search-library": ["filter", "put"],
  "put-onto-battlefield": ["from", "filter", "count", "tapped"],
};

interface Check {
  value: unknown;
  /** Where the value sits in the translation, for error messages. */
  path: string;
  errors: SchemaErrors;
}

function checkDestination({ value, path, errors }: Check): void {
  if (!errors.object(value, path)) return;
  errors.oneOf({ value: value.zone, allowed: ZONES, path: `${path}.zone` });
  const battlefield = value.zone === "battlefield";
  errors.knownKeys({ value, allowed: battlefield ? ["zone", "tapped"] : ["zone"], owner: path });
  if (battlefield) errors.boolean(value.tapped, `${path}.tapped`);
}

/** Checks one entry of `onResolve` against the effect schema, recording errors under `path`. */
export default function checkEffect({ value, path, errors }: Check): void {
  if (!errors.object(value, path)) return;
  const type = value.type as Effect["type"];
  if (!EFFECT_TYPES.includes(type)) {
    return errors.oneOf({ value: type, allowed: EFFECT_TYPES, path: `${path}.type` });
  }
  errors.knownKeys({ value, allowed: ["type", ...EFFECT_KEYS[type]], owner: path });
  if (type === "draw") return errors.positiveInteger(value.count, `${path}.count`);
  errors.oneOf({ value: value.filter, allowed: CARD_FILTERS, path: `${path}.filter` });
  if (type === "put-onto-battlefield") {
    errors.oneOf({ value: value.from, allowed: ["hand"], path: `${path}.from` });
    errors.positiveInteger(value.count, `${path}.count`);
    return errors.boolean(value.tapped, `${path}.tapped`);
  }
  const put = value.put;
  if (!Array.isArray(put) || put.length === 0) return errors.add(`${path}.put must be a non-empty array`);
  put.forEach((destination, i) => checkDestination({ value: destination, path: `${path}.put[${i}]`, errors }));
}

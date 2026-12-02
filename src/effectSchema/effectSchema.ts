import { z } from "zod";

const cardFilter = z.enum(["land", "basic-land"], { error: 'must be one of "land", "basic-land"' });
const tapped = z.boolean({ error: "must be true or false" });
const positiveInteger = z.int({ error: "must be a positive integer" }).min(1, "must be a positive integer");

const destination = z.discriminatedUnion(
  "zone",
  [z.strictObject({ zone: z.literal("hand") }), z.strictObject({ zone: z.literal("battlefield"), tapped })],
  { error: 'must be one of "hand", "battlefield"' },
);

/** One entry of `onResolve`. Unknown keys and values are errors: a wrong translation is worse than none (ADR 0001). */
const effectSchema = z.discriminatedUnion(
  "type",
  [
    z.strictObject({ type: z.literal("draw"), count: positiveInteger }),
    z.strictObject({
      type: z.literal("search-library"),
      filter: cardFilter,
      put: z.array(destination, { error: "must be an array" }).min(1, "must be a non-empty array"),
    }),
    z.strictObject({
      type: z.literal("put-onto-battlefield"),
      from: z.literal("hand", { error: 'must be one of "hand"' }),
      filter: cardFilter,
      count: positiveInteger,
      tapped,
    }),
  ],
  { error: 'must be one of "draw", "search-library", "put-onto-battlefield"' },
);

export default effectSchema;

import { z } from "zod";
import effectSchema from "./effectSchema.js";
import manaOptionSchema from "./manaOptionSchema.js";

const nonEmptyString = z.string({ error: "must be a non-empty string" }).refine((s) => s.trim() !== "", {
  error: "must be a non-empty string",
});

const description = z.strictObject({
  onResolve: z.array(effectSchema, { error: "must be an array" }),
  tapForMana: z.array(manaOptionSchema, { error: "must be an array" }),
  entersTapped: z.boolean({ error: "must be true or false" }),
  opponentFacing: z.array(nonEmptyString, { error: "must be an array" }),
});

/** An effect translator's output in the effect schema (ADR 0001): a description, or why the effect does not fit. */
const translationSchema = z.discriminatedUnion(
  "fits",
  [
    z.strictObject({ fits: z.literal(true), description }),
    z.strictObject({ fits: z.literal(false), why: nonEmptyString }),
  ],
  { error: "must be true or false" },
);

export default translationSchema;

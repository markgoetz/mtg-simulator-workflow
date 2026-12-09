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
  ignoredParts: z.array(nonEmptyString, { error: "must be an array" }),
});

/** One face of a card in the effect schema (ADR 0001): a description, or why the face does not fit. */
const faceTranslation = z.discriminatedUnion(
  "fits",
  [
    z.strictObject({ fits: z.literal(true), description }),
    z.strictObject({ fits: z.literal(false), why: nonEmptyString }),
  ],
  { error: "must be true or false" },
);

/** An effect translator's output: one translation per face of the card, in the order of `CardData.faces`. */
const translationSchema = z.strictObject({
  faces: z.array(faceTranslation, { error: "must be an array" }).min(1, "must be a non-empty array"),
});

export default translationSchema;

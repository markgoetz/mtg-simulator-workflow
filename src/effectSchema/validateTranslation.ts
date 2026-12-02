import { z } from "zod";
import type EffectTranslation from "./EffectTranslation.js";
import translationSchema from "./translationSchema.js";

export type TranslationValidation =
  { valid: true; translation: EffectTranslation } | { valid: false; errors: string[] };

/** The error messages for one issue, each starting with the path of the value at fault. */
function describe(issue: z.core.$ZodIssue): string[] {
  const path = issue.path.reduce<string>(
    (soFar, key) =>
      typeof key === "number" ? `${soFar}[${key}]` : soFar === "" ? String(key) : `${soFar}.${String(key)}`,
    "",
  );
  if (issue.code === "unrecognized_keys") {
    return issue.keys.map((key) => `${path || "the translation"} has an unknown key: ${key}`);
  }
  if (issue.code === "invalid_type" && (issue.expected === "object" || issue.expected === "array")) {
    return [`${path || "the translation"} must be ${issue.expected === "object" ? "an object" : "an array"}`];
  }
  return [`${path} ${issue.message}`];
}

/**
 * Checks that an effect translator's output fits the effect schema exactly (ADR 0001). A wrong translation is
 * worse than an unsupported card, so unknown keys and values are errors. Returns every error, each naming its path.
 */
export default function validateTranslation(value: unknown): TranslationValidation {
  const result = translationSchema.safeParse(value);
  if (result.success) return { valid: true, translation: result.data };
  return { valid: false, errors: result.error.issues.flatMap(describe) };
}

import { z } from "zod";
import { translationSchema } from "../effectSchema/index.js";

/** Keywords the API's structured output does not accept; `parseTranslation` still enforces what they said. */
const UNSUPPORTED_KEYWORDS = new Set(["$schema", "minimum", "maximum"]);

/** Fits a JSON Schema to structured output: it takes `anyOf` but not `oneOf` (the two agree here), and no numeric bounds. */
function forStructuredOutput(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(forStructuredOutput);
  if (typeof node !== "object" || node === null) return node;
  return Object.fromEntries(
    Object.entries(node)
      .filter(([key]) => !UNSUPPORTED_KEYWORDS.has(key))
      .map(([key, value]) => [key === "oneOf" ? "anyOf" : key, forStructuredOutput(value)]),
  );
}

/** The JSON Schema the model's answer must match, made from the effect schema so the two cannot drift apart. */
const outputJsonSchema = forStructuredOutput(z.toJSONSchema(translationSchema)) as Record<string, unknown>;

export default outputJsonSchema;

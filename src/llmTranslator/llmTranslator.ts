import type { CardData } from "../cardData/index.js";
import { InvalidTranslationError, parseTranslation, type EffectTranslator } from "../effectSchema/index.js";
import describeCard from "./describeCard.js";
import type LlmClient from "./LlmClient.js";
import outputJsonSchema from "./outputJsonSchema.js";
import systemPrompt from "./systemPrompt.js";

/** The model that translates cards unless `--translator-model` names another. */
export const DEFAULT_TRANSLATOR_MODEL = "claude-haiku-5-5";

/** Room for a translation of every face of the largest cards. */
const MAX_OUTPUT_TOKENS = 4096;

interface LlmTranslatorOptions {
  client: LlmClient;
  model: string;
}

function parseAnswer({ text, card }: { text: string; card: CardData }): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new InvalidTranslationError([`the answer for ${card.name} is not JSON: ${text.slice(0, 80)}`]);
  }
}

/**
 * An effect translator that asks an LLM to translate each card (ADR 0001). The answer is requested as structured
 * output and checked with `parseTranslation` all the same: an answer that is cut off, refused or does not match the
 * schema rejects with an `InvalidTranslationError`, and a failed API call rejects with the client's own error.
 */
export default function llmTranslator({ client, model }: LlmTranslatorOptions): EffectTranslator {
  return {
    async translate(card) {
      const response = await client.messages.create({
        model,
        max_tokens: MAX_OUTPUT_TOKENS,
        system: systemPrompt,
        messages: [{ role: "user", content: describeCard(card) }],
        output_config: { format: { type: "json_schema", schema: outputJsonSchema } },
      });
      if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") {
        throw new InvalidTranslationError([
          `the model stopped without an answer for ${card.name}: ${response.stop_reason}`,
        ]);
      }
      const text = response.content.find((block) => block.type === "text")?.text;
      if (text === undefined) throw new InvalidTranslationError([`the model gave no text for ${card.name}`]);
      return parseTranslation(parseAnswer({ text, card }));
    },
  };
}

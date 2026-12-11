import Anthropic from "@anthropic-ai/sdk";
import type LlmClient from "./LlmClient.js";

/** The real client: a thin adapter over the Anthropic SDK, checked by running the tool, not by a test. */
export default function createAnthropicClient({ apiKey }: { apiKey: string }): LlmClient {
  return new Anthropic({ apiKey });
}

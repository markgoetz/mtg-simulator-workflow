/** The part of the Anthropic client the effect translator uses. Tests inject a fake; `createAnthropicClient` is the real one. */
export default interface LlmClient {
  messages: {
    create(request: LlmRequest): Promise<LlmResponse>;
  };
}

/** A request for one JSON answer that matches `output_config.format.schema`. */
export interface LlmRequest {
  model: string;
  max_tokens: number;
  system: string;
  messages: { role: "user"; content: string }[];
  output_config: { format: { type: "json_schema"; schema: Record<string, unknown> } };
}

export interface LlmResponse {
  content: { type: string; text?: string }[];
  stop_reason: string | null;
}

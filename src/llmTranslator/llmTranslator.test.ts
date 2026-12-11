import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import { InvalidTranslationError } from "../effectSchema/index.js";
import type LlmClient from "./LlmClient.js";
import type { LlmRequest, LlmResponse } from "./LlmClient.js";
import llmTranslator from "./llmTranslator.js";

const SOL_RING: CardData = {
  name: "Sol Ring",
  layout: "normal",
  manaCost: "{1}",
  typeLine: "Artifact",
  oracleText: "{T}: Add {C}{C}.",
  colorIdentity: [],
  faces: [{ name: "Sol Ring", manaCost: "{1}", typeLine: "Artifact", oracleText: "{T}: Add {C}{C}." }],
};
const FIRE_ICE: CardData = {
  name: "Fire // Ice",
  layout: "split",
  manaCost: "{1}{R} // {1}{U}",
  typeLine: "Instant // Instant",
  oracleText: "Fire deals 2 damage divided as you choose among one or two targets.\n//\nTap target permanent.",
  colorIdentity: ["R", "U"],
  faces: [
    { name: "Fire", manaCost: "{1}{R}", typeLine: "Instant", oracleText: "Fire deals 2 damage divided as you choose." },
    { name: "Ice", manaCost: "{1}{U}", typeLine: "Instant", oracleText: "Tap target permanent." },
  ],
};

const SOL_RING_ANSWER = {
  faces: [
    {
      fits: true,
      description: {
        onResolve: [],
        tapForMana: ["C", "C"],
        entersTapped: false,
        opponentFacing: [],
        ignoredParts: [],
      },
    },
  ],
};

/** A client that answers every request with the given response and keeps the requests it was sent. */
function fakeClient(response: LlmResponse | Error) {
  const requests: LlmRequest[] = [];
  const client: LlmClient = {
    messages: {
      create: (request) => {
        requests.push(request);
        return response instanceof Error ? Promise.reject(response) : Promise.resolve(response);
      },
    },
  };
  return { client, requests };
}

const answer = (value: unknown): LlmResponse => ({
  content: [{ type: "text", text: JSON.stringify(value) }],
  stop_reason: "end_turn",
});

describe("llmTranslator", () => {
  it("returns the translation the model answers with", async () => {
    const { client } = fakeClient(answer(SOL_RING_ANSWER));

    expect(await llmTranslator({ client, model: "m" }).translate(SOL_RING)).toEqual(SOL_RING_ANSWER);
  });

  it("asks the given model for a JSON answer to the card's faces, with the rules in the system prompt", async () => {
    const { client, requests } = fakeClient(answer(SOL_RING_ANSWER));

    await llmTranslator({ client, model: "claude-test-model" }).translate(FIRE_ICE);

    const [request] = requests;
    expect(request).toMatchObject({ model: "claude-test-model", output_config: { format: { type: "json_schema" } } });
    expect(request!.messages).toHaveLength(1);
    expect(request!.messages[0]!.content).toContain("Card: Fire // Ice");
    expect(request!.messages[0]!.content).toContain("Face 1 of 2: Fire");
    expect(request!.messages[0]!.content).toContain("Face 2 of 2: Ice");
    expect(request!.messages[0]!.content).toContain("Tap target permanent.");
    expect(request!.system).toContain("would make the deck look BETTER");
    expect(request!.system).toContain("enters tapped unless");
  });

  it("describes the schema of one translation per face in the request", async () => {
    const { client, requests } = fakeClient(answer(SOL_RING_ANSWER));

    await llmTranslator({ client, model: "m" }).translate(SOL_RING);

    const { schema } = requests[0]!.output_config.format;
    expect(schema).toMatchObject({ type: "object", required: ["faces"], additionalProperties: false });
    expect(JSON.stringify(schema)).not.toContain("oneOf");
  });

  it("rejects with an InvalidTranslationError when the answer does not match the schema", async () => {
    const { client } = fakeClient(answer({ faces: [{ fits: true }] }));

    await expect(llmTranslator({ client, model: "m" }).translate(SOL_RING)).rejects.toBeInstanceOf(
      InvalidTranslationError,
    );
  });

  it("rejects with an InvalidTranslationError when the answer is not JSON", async () => {
    const { client } = fakeClient({ content: [{ type: "text", text: "Sure! Here you go" }], stop_reason: "end_turn" });

    await expect(llmTranslator({ client, model: "m" }).translate(SOL_RING)).rejects.toThrow(
      /answer for Sol Ring is not JSON/,
    );
  });

  it.each(["refusal", "max_tokens"])(
    "rejects with an InvalidTranslationError when the model stopped with %s",
    async (reason) => {
      const { client } = fakeClient({ content: [], stop_reason: reason });

      const translation = llmTranslator({ client, model: "m" }).translate(SOL_RING);

      await expect(translation).rejects.toBeInstanceOf(InvalidTranslationError);
      await expect(translation).rejects.toThrow(reason);
    },
  );

  it("rejects with an InvalidTranslationError when the answer has no text", async () => {
    const { client } = fakeClient({ content: [{ type: "thinking" }], stop_reason: "end_turn" });

    await expect(llmTranslator({ client, model: "m" }).translate(SOL_RING)).rejects.toBeInstanceOf(
      InvalidTranslationError,
    );
  });

  it("passes on an API failure as it is, so the Batch stops", async () => {
    const failure = new Error("529 overloaded");
    const { client } = fakeClient(failure);

    const rejection = await llmTranslator({ client, model: "m" })
      .translate(SOL_RING)
      .catch((e: unknown) => e);

    expect(rejection).toBe(failure);
  });
});

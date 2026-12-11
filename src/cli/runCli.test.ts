import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { recordedTranslator, type EffectTranslator } from "../effectSchema/index.js";
import type { LlmClient, LlmRequest } from "../llmTranslator/index.js";
import runCli from "./runCli.js";

const CARDS = fileURLToPath(new URL("../cardData/fixtures/oracle-cards-sample.jsonl", import.meta.url));
const DECKLIST = ["1 Sol Ring", "98 Forest", "", "1 Atraxa, Praetors' Voice"].join("\n");

function decklistFile(name: string, lines: string[]): string {
  const path = join(mkdtempSync(join(tmpdir(), "runCli-")), name);
  writeFileSync(path, lines.join("\n"));
  return path;
}

/** Runs the CLI with the fixture Card cache, writing the Game logs to a fresh directory. */
async function play(...args: string[]) {
  const logs = join(mkdtempSync(join(tmpdir(), "runCli-")), "logs");
  const effects = join(mkdtempSync(join(tmpdir(), "runCli-")), "effects");
  const out = await runCli([...args, "--cards", CARDS, "--logs", logs, "--effects", effects], {
    effectTranslator: recordedTranslator({}),
  });
  const gameLogs = () =>
    readdirSync(logs).map((file) =>
      readFileSync(join(logs, file), "utf8")
        .trimEnd()
        .split("\n")
        .map((line) => JSON.parse(line) as Record<string, unknown>),
    );
  return { out, logs, gameLogs };
}

/** stdout is the Batch summary, a blank line, then the commander cast turn distribution table. */
const summary = (out: string): string[] => out.split("\n\n")[0]!.split("\n");
const tableRows = (out: string): string[] => out.split("\n\n")[1]!.split("\n").slice(2);

describe("runCli decklist file location", () => {
  it("reads the Decklist from the path as given", async () => {
    const { gameLogs } = await play(decklistFile("atraxa.txt", [DECKLIST]), "--games", "1");

    expect(gameLogs()[0]![0]).toMatchObject({ commanders: ["Atraxa, Praetors' Voice"] });
  });

  it("does not look in a decks folder for a bare file name", async () => {
    await expect(runCli(["missing.txt"])).rejects.toThrow(/^Decklist file not found: missing\.txt$/);
  });

  it("plays with both commanders in the command zone for a partner pair, and accepts --commander twice", async () => {
    const path = decklistFile("partners.txt", [
      "1 Sol Ring",
      "97 Forest",
      "1 Tymna the Weaver",
      "1 Thrasios, Triton Hero",
    ]);

    const { out, gameLogs } = await play(
      path,
      "--commander",
      "Tymna the Weaver",
      "--commander",
      "Thrasios, Triton Hero",
      "--games",
      "1",
      "--horizon",
      "2",
    );

    const [setup, shuffle] = gameLogs()[0]!;
    expect(setup).toMatchObject({ commanders: ["Tymna the Weaver", "Thrasios, Triton Hero"] });
    expect(shuffle?.library).toHaveLength(98);
    // With only Forests for mana, neither commander can be paid for: Tymna needs {W}{B}, Thrasios {U}.
    expect(tableRows(out)).toEqual([
      "| Tymna the Weaver | 0 (0%) | 0 (0%) | 1 (100%) |",
      "| Thrasios, Triton Hero | 0 (0%) | 0 (0%) | 1 (100%) |",
    ]);
  });

  it("lets --commander replace the Commander section", async () => {
    const path = decklistFile("replace.txt", [
      "Commander",
      "1 Tymna the Weaver",
      "Deck",
      "1 Atraxa, Praetors' Voice",
      "98 Forest",
    ]);

    const { gameLogs } = await play(path, "--commander", "Atraxa, Praetors' Voice", "--games", "1");

    const [setup, shuffle] = gameLogs()[0]!;
    expect(setup).toMatchObject({ commanders: ["Atraxa, Praetors' Voice"] });
    expect(shuffle?.library).toContain("Tymna the Weaver");
  });
});

describe("runCli Batch", () => {
  // Every hand is seven Forests, so the heuristic Player agent has the three Forests for Marwyn's {2}{G} on turn 3.
  const marwyn = () => decklistFile("marwyn.txt", ["1 Marwyn, the Nurturer", "99 Forest"]);
  const playMarwyn = (...options: string[]) => play(marwyn(), "--commander", "Marwyn, the Nurturer", ...options);

  it("prints the seed, the number of Games, the Horizon, the Player agent and where the Game logs are", async () => {
    const { out, logs } = await playMarwyn("--seed", "7", "--games", "3", "--horizon", "4");

    expect(summary(out)).toEqual([
      "Seed: 7",
      "Games: 3",
      "Horizon: 4",
      "Player agent: heuristic",
      `Game logs: ${logs}`,
    ]);
  });

  it("prints the commander cast turn distribution as a Markdown table with a column per turn", async () => {
    const table = (await playMarwyn("--seed", "1", "--games", "2")).out.split("\n\n")[1]!.split("\n");

    expect(table).toEqual([
      "| Commander | Turn 1 | Turn 2 | Turn 3 | Turn 4 | Turn 5 | Turn 6 | Not cast |",
      "| --- | --- | --- | --- | --- | --- | --- | --- |",
      "| Marwyn, the Nurturer | 0 (0%) | 0 (0%) | 2 (100%) | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) |",
    ]);
  });

  it("plays 100 Games by default and writes one Game log per Game", async () => {
    const { out, gameLogs } = await playMarwyn("--seed", "1", "--horizon", "1");

    expect(summary(out)).toContain("Games: 100");
    expect(gameLogs()).toHaveLength(100);
  });

  it("writes each Game's log, seeded one higher than the Game before it", async () => {
    const { logs, gameLogs } = await playMarwyn("--seed", "41", "--games", "3", "--horizon", "1");

    expect(readdirSync(logs)).toEqual(["game-1.jsonl", "game-2.jsonl", "game-3.jsonl"]);
    expect(gameLogs().map(([setup]) => [setup?.gameNumber, setup?.seed])).toEqual([
      [1, 41],
      [2, 42],
      [3, 43],
    ]);
  });

  it("plays with the heuristic Player agent by default", async () => {
    expect(tableRows((await playMarwyn("--games", "1", "--horizon", "3")).out)).toEqual([
      "| Marwyn, the Nurturer | 0 (0%) | 0 (0%) | 1 (100%) | 0 (0%) |",
    ]);
  });

  it("plays with the scripted Player agent, which passes every turn, when asked", async () => {
    const { out } = await playMarwyn("--games", "1", "--horizon", "3", "--agent", "scripted");

    expect(summary(out)).toContain("Player agent: scripted");
    expect(tableRows(out)).toEqual(["| Marwyn, the Nurturer | 0 (0%) | 0 (0%) | 0 (0%) | 1 (100%) |"]);
  });

  it.each(["llm", "", "toString"])("rejects the agent %j, naming the option and the choices", async (agent) => {
    await expect(playMarwyn(`--agent=${agent}`)).rejects.toThrow(
      `--agent must be one of heuristic, scripted, got "${agent}"`,
    );
  });

  it.each(["0", "abc", "-1", "4294967296"])("rejects the number of Games %s, naming the option", async (games) => {
    await expect(playMarwyn(`--games=${games}`)).rejects.toThrow(
      `--games must be an integer from 1 to 4294967295, got "${games}"`,
    );
  });
});

describe("runCli card effects", () => {
  const failing: EffectTranslator = { translate: () => Promise.reject(new Error("the API is down")) };

  it("fails before touching the Game logs of an earlier run when the effect translator fails", async () => {
    const work = mkdtempSync(join(tmpdir(), "runCli-"));
    const path = decklistFile("atraxa.txt", [DECKLIST]);
    const earlier = join(work, "results", "atraxa", "seed-1", "gamelogs", "game-1.jsonl");
    mkdirSync(join(work, "results", "atraxa", "seed-1", "gamelogs"), { recursive: true });
    writeFileSync(earlier, "earlier\n");
    const cwd = process.cwd();
    process.chdir(work);
    try {
      await expect(
        runCli([path, "--seed", "1", "--games", "1", "--cards", CARDS], { effectTranslator: failing }),
      ).rejects.toThrow(/^Translating .* failed: the API is down$/);
    } finally {
      process.chdir(cwd);
    }

    expect(readFileSync(earlier, "utf8")).toBe("earlier\n");
  });
});

describe("runCli LLM translation", () => {
  const NOTHING = { onResolve: [], tapForMana: [], entersTapped: false, opponentFacing: [], ignoredParts: [] };
  const ANSWER = JSON.stringify({ faces: [{ fits: true, description: NOTHING }] });
  const MARWYN = ["1 Marwyn, the Nurturer", "99 Forest"];
  const scratch = () => mkdtempSync(join(tmpdir(), "runCli-"));

  /** A fake Anthropic client that answers every request with a valid translation and keeps the requests. */
  function fakeClient() {
    const requests: LlmRequest[] = [];
    const client: LlmClient = {
      messages: {
        create: (request) => {
          requests.push(request);
          return Promise.resolve({ content: [{ type: "text", text: ANSWER }], stop_reason: "end_turn" });
        },
      },
    };
    return { client, requests };
  }

  const args = (effects: string, ...extra: string[]) => [
    decklistFile("marwyn.txt", MARWYN),
    "--commander",
    "Marwyn, the Nurturer",
    "--cards",
    CARDS,
    "--games",
    "1",
    "--horizon",
    "1",
    "--effects",
    effects,
    ...extra,
  ];

  it("translates each card that is not cached once, with the default model, and caches the translations", async () => {
    const effects = join(scratch(), "effects");
    const { client, requests } = fakeClient();

    await runCli(args(effects, "--logs", join(scratch(), "logs")), { llmClient: client });

    expect(requests.map((r) => r.model)).toEqual(["claude-haiku-5-5", "claude-haiku-5-5"]);
    expect(readdirSync(effects).sort()).toEqual(["forest.json", "marwyn-the-nurturer.json"]);
  });

  it("asks the model given by --translator-model", async () => {
    const { client, requests } = fakeClient();

    await runCli(
      args(join(scratch(), "effects"), "--logs", join(scratch(), "logs"), "--translator-model", "claude-x"),
      {
        llmClient: client,
      },
    );

    expect(new Set(requests.map((r) => r.model))).toEqual(new Set(["claude-x"]));
  });

  it("needs no API key and no LLM call once every card is cached", async () => {
    const effects = join(scratch(), "effects");
    await runCli(args(effects, "--logs", join(scratch(), "logs")), { llmClient: fakeClient().client });
    const { client, requests } = fakeClient();

    await runCli(args(effects, "--logs", join(scratch(), "logs")), { env: {}, llmClient: client });
    await runCli(args(effects, "--logs", join(scratch(), "logs")), { env: {} });

    expect(requests).toEqual([]);
  });

  it("fails without an API key when cards need translating, naming how many and which, and writes nothing", async () => {
    const logs = join(scratch(), "logs");

    await expect(runCli(args(join(scratch(), "effects"), "--logs", logs), { env: {} })).rejects.toThrow(
      "2 cards need translating, but ANTHROPIC_API_KEY is not set. Set it to translate: Marwyn, the Nurturer, Forest. " +
        "Cards already translated need no key.",
    );
    expect(existsSync(logs)).toBe(false);
  });

  it("says 1 card when only one needs translating, and shortens a long list", async () => {
    const effects = join(scratch(), "effects");
    await runCli(args(effects, "--logs", join(scratch(), "logs")), { llmClient: fakeClient().client });
    writeFileSync(join(effects, "forest.json"), "{}");

    await expect(runCli(args(effects, "--logs", join(scratch(), "logs")), { env: {} })).rejects.toThrow(
      /^1 card needs translating, but ANTHROPIC_API_KEY is not set\. Set it to translate: Forest\./,
    );
  });

  it("stops before the first Game, keeping the cached translations, when the API fails", async () => {
    const effects = join(scratch(), "effects");
    const logs = join(scratch(), "logs");
    let calls = 0;
    const client: LlmClient = {
      messages: {
        create: () => {
          if (++calls === 2) return Promise.reject(new Error("529 overloaded"));
          return Promise.resolve({ content: [{ type: "text", text: ANSWER }], stop_reason: "end_turn" });
        },
      },
    };

    await expect(runCli(args(effects, "--logs", logs), { llmClient: client })).rejects.toThrow(
      /^Translating Forest failed: 529 overloaded$/,
    );
    expect(readdirSync(effects)).toEqual(["marwyn-the-nurturer.json"]);
    expect(existsSync(logs)).toBe(false);
  });
});

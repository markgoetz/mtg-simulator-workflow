import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const cli = fileURLToPath(new URL("../src/main.ts", import.meta.url));
const tsx = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const cards = fileURLToPath(new URL("../src/cardData/fixtures/oracle-cards-sample.jsonl", import.meta.url));
/** Cached translations of the fixture Decklists' cards, so no test needs the LLM. */
const effects = fileURLToPath(new URL("./fixtures/effects", import.meta.url));

/** Runs the CLI in a fresh working directory, so the default Game log directory lands there. */
const run = (...args: string[]) => runIn(mkdtempSync(join(tmpdir(), "cli-")), ...args);

/** Runs the CLI in the given working directory, without an API key and (unless told otherwise) with the cached translations. */
function runIn(cwd: string, ...args: string[]) {
  const env = { ...process.env, ANTHROPIC_API_KEY: undefined };
  const result = spawnSync(process.execPath, ["--import", tsx, cli, "--effects", effects, ...args], {
    cwd,
    encoding: "utf8",
    env,
  });
  const { stdout } = result;
  /** stdout is the Batch summary ("Name: value" lines), a blank line, then the distribution table. */
  const summary = Object.fromEntries(
    stdout
      .split("\n\n")[0]!
      .split("\n")
      .map((line) => line.split(": ") as [string, string]),
  );
  const table = stdout.split("\n\n")[1]?.trimEnd().split("\n") ?? [];
  const logs = summary["Game logs"] === undefined ? "" : join(cwd, summary["Game logs"]);
  /** The Game log files, in Game order, each as its list of events. */
  const gameLogs = () =>
    readdirSync(logs).map((file) =>
      readFileSync(join(logs, file), "utf8")
        .trimEnd()
        .split("\n")
        .map((line) => JSON.parse(line) as Record<string, unknown>),
    );
  return { status: result.status, stdout, stderr: result.stderr, summary, table, logs, gameLogs };
}

describe("cli", () => {
  it("plays a Batch for a Decklist file, taking the commander and library from it", () => {
    const { status, gameLogs } = run(fixture("sample-decklist.txt"), "--cards", cards, "--games", "1");
    const [setup, shuffle] = gameLogs()[0]!;

    expect(status).toBe(0);
    expect(setup).toMatchObject({ type: "setup", commanders: ["Atraxa, Praetors' Voice"] });
    expect(shuffle?.library).toHaveLength(99);
  });

  it("reads the commander from the end of a Moxfield export", () => {
    const { status, gameLogs } = run(fixture("moxfield-decklist.txt"), "--cards", cards, "--games", "1");
    const [setup, shuffle] = gameLogs()[0]!;

    expect(status).toBe(0);
    expect(setup).toMatchObject({ commanders: ["Atraxa, Praetors' Voice"] });
    expect(shuffle?.library).toHaveLength(99);
  });

  it("takes the commander from --commander when the file has no Commander section", () => {
    const { stderr } = run(fixture("no-commander.txt"), "--commander", "Atraxa, Praetors' Voice", "--cards", cards);

    expect(stderr).toContain("Decklist has 2 cards");
  });

  it("refuses an invalid Decklist and reports every error with line numbers", () => {
    const { status, stdout, stderr } = run(fixture("invalid-decklist.txt"), "--cards", cards);

    expect(status).toBe(1);
    expect(stdout).toBe("");
    expect(stderr).toContain("The Decklist is not valid for Commander");
    expect(stderr).toContain("Decklist has 9 cards");
    expect(stderr).toContain("| Card not found | 6 | Nonexistent Card |");
    expect(stderr).toContain("| Color identity | 5 | Lightning Bolt |");
    expect(stderr).toContain("| Singleton | 5 | Lightning Bolt | 2 copies; only 1 allowed |");
  });

  it("fails with an error naming the line for a malformed Decklist", () => {
    const { status, stderr } = run(fixture("malformed.txt"), "--cards", cards);

    expect(status).toBe(1);
    expect(stderr).toMatch(/line 4.*Sol Ring please/);
  });

  it("tells how many cards need translating when there is no API key, before writing any Game log", () => {
    const empty = mkdtempSync(join(tmpdir(), "cli-effects-"));
    const cwd = mkdtempSync(join(tmpdir(), "cli-"));

    const { status, stdout, stderr } = runIn(cwd, fixture("marwyn-decklist.txt"), "--cards", cards, "--effects", empty);

    expect(status).toBe(1);
    expect(stdout).toBe("");
    expect(stderr).toContain("2 cards need translating, but ANTHROPIC_API_KEY is not set");
    expect(stderr).toContain("Marwyn, the Nurturer, Forest");
    expect(existsSync(join(cwd, "results"))).toBe(false);
  });

  it("fails when no commander is given", () => {
    const { status, stderr } = run(fixture("no-commander.txt"), "--cards", cards);

    expect(status).toBe(1);
    expect(stderr).toMatch(/commander/i);
  });

  describe("choosing the Batch", () => {
    const play = (...extra: string[]) => run(fixture("sample-decklist.txt"), "--cards", cards, ...extra);
    // Every hand is seven Forests: the heuristic Player agent mulligans twice, keeps, and has the three
    // Forests for Marwyn's {2}{G} on turn 3.
    const playMarwyn = (...extra: string[]) => run(fixture("marwyn-decklist.txt"), "--cards", cards, ...extra);

    it("plays 100 Games to the default Horizon of 6, writing their Game logs under results/<decklist>/seed-<seed>/gamelogs", () => {
      const { status, summary, logs, gameLogs } = play("--seed", "1");

      expect(status).toBe(0);
      expect(summary).toMatchObject({ Seed: "1", Games: "100", Horizon: "6", "Player agent": "heuristic" });
      expect(summary["Game logs"]).toBe(join("results", "sample-decklist", "seed-1", "gamelogs"));
      expect(readdirSync(logs)).toHaveLength(100);
      expect(gameLogs()[0]![0]).toEqual({
        seq: 0,
        type: "setup",
        turn: 0,
        commanders: ["Atraxa, Praetors' Voice"],
        seed: 1,
        gameNumber: 1,
        horizon: 6,
      });
      expect(gameLogs()[0]!.at(-1)).toMatchObject({ type: "turn-end", turn: 6 });
    });

    it("prints the commander cast turn distribution across the Games", () => {
      // Atraxa needs {G}{W}{U}{B}, and the sample Decklist's lands are all Forests.
      expect(play("--seed", "1", "--games", "3", "--horizon", "2").table).toEqual([
        "| Commander | Turn 1 | Turn 2 | Not cast |",
        "| --- | --- | --- | --- |",
        "| Atraxa, Praetors' Voice | 0 (0%) | 0 (0%) | 3 (100%) |",
      ]);
      expect(playMarwyn("--seed", "1", "--games", "4", "--horizon", "3").table.at(-1)).toBe(
        "| Marwyn, the Nurturer | 0 (0%) | 0 (0%) | 4 (100%) | 0 (0%) |",
      );
    });

    it("plays the Games with the heuristic Player agent, which mulligans a hand of only lands", () => {
      const { gameLogs } = playMarwyn("--seed", "1", "--games", "1");

      expect(gameLogs()[0]!.filter((e) => e.type === "mulligan")).toHaveLength(2);
    });

    it("writes the Game logs to the directory given by --logs", () => {
      const directory = join(mkdtempSync(join(tmpdir(), "cli-logs-")), "atraxa");
      const { summary } = play("--seed", "1", "--games", "2", "--logs", directory);

      expect(summary["Game logs"]).toBe(directory);
      expect(readdirSync(directory)).toEqual(["game-1.jsonl", "game-2.jsonl"]);
    });

    it("plays to the Horizon given by --horizon", () => {
      const turnsPlayed = play("--seed", "1", "--games", "1", "--horizon", "2")
        .gameLogs()[0]!
        .filter((e) => e.type === "turn-start")
        .map((e) => e.turn);

      expect(turnsPlayed).toEqual([1, 2]);
    });

    it("reproduces the same Games and distribution for the same seed with the heuristic Player agent", () => {
      const first = playMarwyn("--seed", "5", "--games", "5");
      const second = playMarwyn("--seed", "5", "--games", "5");

      expect(second.gameLogs()).toEqual(first.gameLogs());
      expect(second.table).toEqual(first.table);
      // The Marwyn deck is all Forests, so a different shuffle shows only in a deck of different cards.
      const shuffle = (seed: string) => play("--seed", seed, "--games", "1", "--horizon", "1").gameLogs()[0]![1];
      expect(shuffle("6")).not.toEqual(shuffle("5"));
    });

    it("chooses and prints a seed when --seed is not given, which replays the same Games", () => {
      const first = play("--games", "2", "--horizon", "2");
      const seed = first.summary.Seed!;

      expect(first.status).toBe(0);
      expect(Number(seed)).toBeGreaterThanOrEqual(0);
      expect(Number(seed)).toBeLessThanOrEqual(4294967295);
      expect(first.summary["Game logs"]).toBe(join("results", "sample-decklist", `seed-${seed}`, "gamelogs"));
      expect(play("--seed", seed, "--games", "2", "--horizon", "2").gameLogs()).toEqual(first.gameLogs());
    });

    it("still refuses an invalid Decklist", () => {
      const { status, stdout, stderr } = run(fixture("invalid-decklist.txt"), "--cards", cards, "--seed", "1");

      expect(status).toBe(1);
      expect(stdout).toBe("");
      expect(stderr).toContain("The Decklist is not valid for Commander");
    });

    it.each(["abc", "-1", "1.5", "4294967296"])("rejects the seed %s, naming the option", (seed) => {
      const { status, stderr } = play(`--seed=${seed}`);

      expect(status).toBe(1);
      expect(stderr).toContain(`--seed must be an integer from 0 to 4294967295, got "${seed}"`);
    });

    it.each(["0", "abc", "-2"])("rejects the horizon %s, naming the option", (horizon) => {
      const { status, stderr } = play("--seed", "1", `--horizon=${horizon}`);

      expect(status).toBe(1);
      expect(stderr).toContain(`--horizon must be a positive integer, got "${horizon}"`);
    });

    it.each(["0", "abc"])("rejects the number of Games %s, naming the option", (games) => {
      const { status, stderr } = play("--seed", "1", `--games=${games}`);

      expect(status).toBe(1);
      expect(stderr).toContain(`--games must be an integer from 1 to 4294967295, got "${games}"`);
    });

    it("starts the default Game log directory from scratch when the same Decklist and seed are played again", () => {
      const cwd = mkdtempSync(join(tmpdir(), "cli-"));
      runIn(cwd, fixture("sample-decklist.txt"), "--cards", cards, "--seed", "1", "--games", "3", "--horizon", "1");

      const second = runIn(
        cwd,
        fixture("sample-decklist.txt"),
        "--cards",
        cards,
        "--seed",
        "1",
        "--games",
        "2",
        "--horizon",
        "1",
      );

      expect(second.status).toBe(0);
      expect(readdirSync(second.logs)).toEqual(["game-1.jsonl", "game-2.jsonl"]);
    });

    it("keeps Batches of different Decklists with the same seed apart", () => {
      const cwd = mkdtempSync(join(tmpdir(), "cli-"));
      runIn(cwd, fixture("sample-decklist.txt"), "--cards", cards, "--seed", "1", "--games", "1", "--horizon", "1");
      runIn(cwd, fixture("marwyn-decklist.txt"), "--cards", cards, "--seed", "1", "--games", "1", "--horizon", "1");

      expect(readdirSync(join(cwd, "results"))).toEqual(["marwyn-decklist", "sample-decklist"]);
      expect(readdirSync(join(cwd, "results", "marwyn-decklist"))).toEqual(["seed-1"]);
    });

    it("refuses to write into a Game log directory given by --logs that already holds files", () => {
      const directory = mkdtempSync(join(tmpdir(), "cli-logs-"));
      play("--seed", "1", "--games", "1", "--logs", directory);

      const { status, stderr } = play("--seed", "1", "--games", "1", "--logs", directory);

      expect(status).toBe(1);
      expect(stderr).toContain(`The Game log directory ${directory} is not empty`);
    });

    it("checks the Game log directory before playing, so a bad directory costs no Games", () => {
      const directory = mkdtempSync(join(tmpdir(), "cli-logs-"));
      play("--seed", "1", "--games", "1", "--logs", directory);

      // A Horizon of 100 would fail in Game 1 when the 99-card library runs out; the directory is refused first.
      const { status, stderr } = play("--seed", "1", "--games", "1", "--horizon", "100", "--logs", directory);

      expect(status).toBe(1);
      expect(stderr).toContain(`The Game log directory ${directory} is not empty`);
      expect(stderr).not.toContain("Cannot draw");
    });

    it("says where the Game logs of the Games before a failed Game are", () => {
      const directory = join(mkdtempSync(join(tmpdir(), "cli-logs-")), "atraxa");
      const { status, stderr } = play("--seed", "1", "--games", "3", "--horizon", "100", "--logs", directory);

      expect(status).toBe(1);
      expect(stderr).toContain("Game 1 of 3 (seed 1) failed: Cannot draw on turn");
      expect(stderr).toContain("No Game finished before it, so no Game logs were written");
      expect(stderr).not.toContain(directory);
    });
  });
});

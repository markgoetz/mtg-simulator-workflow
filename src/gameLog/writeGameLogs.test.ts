import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type GameLog from "./GameLog.js";
import writeGameLogs from "./writeGameLogs.js";

const logOf = (gameNumber: number): GameLog => ({
  events: [
    { seq: 0, type: "setup", turn: 0, commanders: ["Marwyn, the Nurturer"], seed: gameNumber, gameNumber, horizon: 1 },
    { seq: 1, type: "turn-start", turn: 1 },
  ],
});
const freshDirectory = () => join(mkdtempSync(join(tmpdir(), "writeGameLogs-")), "logs");

describe("writeGameLogs", () => {
  it("creates the directory and writes each Game log as JSON lines in a file named after its Game", () => {
    const directory = freshDirectory();

    writeGameLogs({ directory, gameLogs: [logOf(1), logOf(2)] });

    expect(readdirSync(directory)).toEqual(["game-001.jsonl", "game-002.jsonl"]);
    expect(readFileSync(join(directory, "game-002.jsonl"), "utf8")).toBe(
      [
        `{"seq":0,"type":"setup","turn":0,"commanders":["Marwyn, the Nurturer"],"seed":2,"gameNumber":2,"horizon":1}`,
        `{"seq":1,"type":"turn-start","turn":1}`,
        "",
      ].join("\n"),
    );
  });

  it("pads Game numbers to the width of the largest, so the files sort in Game order", () => {
    const directory = freshDirectory();

    writeGameLogs({ directory, gameLogs: Array.from({ length: 1000 }, (_, i) => logOf(i + 1)) });

    expect(readdirSync(directory).slice(0, 2)).toEqual(["game-0001.jsonl", "game-0002.jsonl"]);
    expect(readdirSync(directory).at(-1)).toBe("game-1000.jsonl");
  });

  it("refuses to write into a directory that already holds files, so Batches never mix", () => {
    const directory = mkdtempSync(join(tmpdir(), "writeGameLogs-"));
    writeFileSync(join(directory, "game-001.jsonl"), "");

    expect(() => writeGameLogs({ directory, gameLogs: [logOf(1)] })).toThrow(
      `The Game log directory ${directory} is not empty (it holds game-001.jsonl); remove it or write the Game logs elsewhere`,
    );
  });

  it("empties an existing directory first when asked to replace it, so only this Batch's logs remain", () => {
    const directory = freshDirectory();
    writeGameLogs({ directory, gameLogs: [logOf(1), logOf(2), logOf(3)] });

    writeGameLogs({ directory, gameLogs: [logOf(1)], replaceExisting: true });

    expect(readdirSync(directory)).toEqual(["game-001.jsonl"]);
  });

  it("ignores hidden files such as .DS_Store when deciding whether the directory is empty", () => {
    const directory = mkdtempSync(join(tmpdir(), "writeGameLogs-"));
    writeFileSync(join(directory, ".DS_Store"), "");

    writeGameLogs({ directory, gameLogs: [logOf(1)] });

    expect(readdirSync(directory)).toEqual([".DS_Store", "game-001.jsonl"]);
  });

  it("names the files that keep a directory from being empty", () => {
    const directory = mkdtempSync(join(tmpdir(), "writeGameLogs-"));
    writeFileSync(join(directory, "notes.txt"), "");
    writeFileSync(join(directory, "game-001.jsonl"), "");

    expect(() => writeGameLogs({ directory, gameLogs: [logOf(1)] })).toThrow(
      `The Game log directory ${directory} is not empty (it holds game-001.jsonl, notes.txt); remove it or write the Game logs elsewhere`,
    );
  });

  it("fails clearly when the directory is a file", () => {
    const file = join(mkdtempSync(join(tmpdir(), "writeGameLogs-")), "results.txt");
    writeFileSync(file, "");

    expect(() => writeGameLogs({ directory: file, gameLogs: [logOf(1)] })).toThrow(
      `The Game log directory ${file} is a file, not a directory`,
    );
  });

  it("fails clearly on a Game log with no setup event", () => {
    expect(() => writeGameLogs({ directory: freshDirectory(), gameLogs: [{ events: [] }] })).toThrow(
      "The Game log has no setup event giving its Game number",
    );
  });
});

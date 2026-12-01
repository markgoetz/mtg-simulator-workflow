import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import createGameLogWriter from "./createGameLogWriter.js";
import type GameLog from "./GameLog.js";

const logOf = (gameNumber: number): GameLog => ({
  events: [
    { seq: 0, type: "setup", turn: 0, commanders: ["Marwyn, the Nurturer"], seed: gameNumber, gameNumber, horizon: 1 },
    { seq: 1, type: "turn-start", turn: 1 },
  ],
});
const freshDirectory = () => join(mkdtempSync(join(tmpdir(), "createGameLogWriter-")), "logs");

describe("createGameLogWriter", () => {
  it("creates the directory before any Game log is written", () => {
    const directory = freshDirectory();

    createGameLogWriter({ directory, games: 2 });

    expect(readdirSync(directory)).toEqual([]);
  });

  it("writes each Game log as soon as it is given, as JSON lines in a file named after its Game", () => {
    const directory = freshDirectory();
    const write = createGameLogWriter({ directory, games: 2 });

    write(logOf(1));
    expect(readdirSync(directory)).toEqual(["game-1.jsonl"]);

    write(logOf(2));
    expect(readdirSync(directory)).toEqual(["game-1.jsonl", "game-2.jsonl"]);
    expect(readFileSync(join(directory, "game-2.jsonl"), "utf8")).toBe(
      [
        `{"seq":0,"type":"setup","turn":0,"commanders":["Marwyn, the Nurturer"],"seed":2,"gameNumber":2,"horizon":1}`,
        `{"seq":1,"type":"turn-start","turn":1}`,
        "",
      ].join("\n"),
    );
  });

  it("pads Game numbers to the number of digits in the number of Games, so the files sort in Game order", () => {
    const directory = freshDirectory();
    const write = createGameLogWriter({ directory, games: 20000 });

    write(logOf(1));
    write(logOf(20000));

    expect(readdirSync(directory)).toEqual(["game-00001.jsonl", "game-20000.jsonl"]);
  });

  it("does not pad the Game numbers of a Batch of fewer than ten Games", () => {
    const directory = freshDirectory();
    const write = createGameLogWriter({ directory, games: 9 });

    write(logOf(1));
    write(logOf(9));

    expect(readdirSync(directory)).toEqual(["game-1.jsonl", "game-9.jsonl"]);
  });

  it("works out the file name width without one argument per Game, so a very large Batch does not overflow", () => {
    const directory = freshDirectory();

    createGameLogWriter({ directory, games: 4294967295 })(logOf(1));

    expect(readdirSync(directory)).toEqual(["game-0000000001.jsonl"]);
  });

  it("refuses a directory that already holds files before any Game is played, so Batches never mix", () => {
    const directory = mkdtempSync(join(tmpdir(), "createGameLogWriter-"));
    writeFileSync(join(directory, "game-001.jsonl"), "");

    expect(() => createGameLogWriter({ directory, games: 1 })).toThrow(
      `The Game log directory ${directory} is not empty (it holds game-001.jsonl); remove it or write the Game logs elsewhere`,
    );
  });

  it("empties an existing directory first when asked to replace it, so only this Batch's logs remain", () => {
    const directory = freshDirectory();
    const first = createGameLogWriter({ directory, games: 3 });
    [1, 2, 3].forEach((n) => first(logOf(n)));

    createGameLogWriter({ directory, games: 1, replaceExisting: true });

    expect(readdirSync(directory)).toEqual([]);
  });

  it("ignores hidden files such as .DS_Store when deciding whether the directory is empty", () => {
    const directory = mkdtempSync(join(tmpdir(), "createGameLogWriter-"));
    writeFileSync(join(directory, ".DS_Store"), "");

    createGameLogWriter({ directory, games: 1 })(logOf(1));

    expect(readdirSync(directory)).toEqual([".DS_Store", "game-1.jsonl"]);
  });

  it("names the files that keep a directory from being empty", () => {
    const directory = mkdtempSync(join(tmpdir(), "createGameLogWriter-"));
    writeFileSync(join(directory, "notes.txt"), "");
    writeFileSync(join(directory, "game-001.jsonl"), "");

    expect(() => createGameLogWriter({ directory, games: 1 })).toThrow(
      `The Game log directory ${directory} is not empty (it holds game-001.jsonl, notes.txt); remove it or write the Game logs elsewhere`,
    );
  });

  it("fails clearly when the directory is a file", () => {
    const file = join(mkdtempSync(join(tmpdir(), "createGameLogWriter-")), "results.txt");
    writeFileSync(file, "");

    expect(() => createGameLogWriter({ directory: file, games: 1 })).toThrow(
      `The Game log directory ${file} is a file, not a directory`,
    );
    expect(existsSync(file)).toBe(true);
  });

  it("fails clearly when a folder in the directory's path is a file", () => {
    const file = join(mkdtempSync(join(tmpdir(), "createGameLogWriter-")), "notes.txt");
    writeFileSync(file, "");
    const directory = join(file, "logs");

    expect(() => createGameLogWriter({ directory, games: 1 })).toThrow(
      `The Game log directory ${directory} cannot be created: a folder in its path is a file`,
    );
  });

  it("fails clearly on a Game log with no setup event", () => {
    const write = createGameLogWriter({ directory: freshDirectory(), games: 1 });

    expect(() => write({ events: [] })).toThrow("The Game log has no setup event giving its Game number");
  });
});

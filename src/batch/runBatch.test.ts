import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadCardCache, resolveDecklist } from "../cardData/index.js";
import { parseDecklist } from "../decklist/index.js";
import { recordedTranslator } from "../effectSchema/index.js";
import type { GameLog } from "../gameLog/index.js";
import type { GameView } from "../gameView/index.js";
import { heuristicAgent, scriptedAgent, type Action, type PlayerAgent } from "../playerAgent/index.js";
import prepareEffects from "./prepareEffects.js";
import runBatch, { type BatchDeps, type RunBatchOptions } from "./runBatch.js";
import { MAX_ACTIONS_PER_TURN } from "./playGame.js";
import { MAX_GAMES, MAX_SEED } from "./validateBatchConfig.js";

/** Plays a Batch, collecting the Game logs runBatch hands over one at a time. */
function collectBatch({ deps, ...options }: Omit<RunBatchOptions, "deps"> & { deps: Omit<BatchDeps, "onGameLog"> }) {
  const gameLogs: GameLog[] = [];
  const { seed } = runBatch({ ...options, deps: { ...deps, onGameLog: (log) => gameLogs.push(log) } });
  return { seed, gameLogs };
}

const cardCache = loadCardCache(
  fileURLToPath(new URL("../cardData/fixtures/oracle-cards-sample.jsonl", import.meta.url)),
);
const decklist = parseDecklist(
  readFileSync(fileURLToPath(new URL("./fixtures/small-decklist.txt", import.meta.url)), "utf8"),
);

const DECK_CARDS = [
  "Sol Ring",
  "Arcane Signet",
  "Command Tower",
  "Rhystic Study",
  "Cultivate",
  "Birds of Paradise",
  "Lightning Bolt",
  "Swords to Plowshares",
  "Counterspell",
  "Brainstorm",
  "Lim-Dûl's Vault",
  "Jötun Grunt",
  "Æther Vial",
  "Kodama's Reach",
  "Forest",
];

function shuffleOf(log: GameLog): string[] {
  const shuffle = log.events.find((e) => e.type === "shuffle");
  if (shuffle?.type !== "shuffle") throw new Error("no shuffle event in the Game log");
  return shuffle.library;
}

function playGame(config: { seed?: number; horizon?: number; games?: number } = {}) {
  const { gameLogs } = collectBatch({
    decklist,
    config: { seed: 1, horizon: 6, games: 1, ...config },
    deps: { cardCache, effects: new Map(), createPlayerAgent: () => scriptedAgent() },
  });
  return gameLogs[0]!;
}

describe("runBatch", () => {
  it("plays one Game on the draw, writing setup, shuffle, an opening hand of 7, a keep and four events per turn", () => {
    const log = playGame({ horizon: 2 });

    expect(log.events.map((e) => [e.seq, e.turn, e.type])).toEqual([
      [0, 0, "setup"],
      [1, 0, "shuffle"],
      ...[2, 3, 4, 5, 6, 7, 8].map((seq) => [seq, 0, "draw"]),
      [9, 0, "keep"],
      [10, 1, "turn-start"],
      [11, 1, "draw"],
      [12, 1, "pass"],
      [13, 1, "turn-end"],
      [14, 2, "turn-start"],
      [15, 2, "draw"],
      [16, 2, "pass"],
      [17, 2, "turn-end"],
    ]);
    expect(log.events[0]).toEqual({
      seq: 0,
      type: "setup",
      turn: 0,
      commanders: ["Atraxa, Praetors' Voice"],
      seed: 1,
      gameNumber: 1,
      horizon: 2,
    });
  });

  it("plays to the configured Horizon", () => {
    expect(playGame({ horizon: 6 }).events).toHaveLength(2 + 7 + 1 + 6 * 4);
  });

  it("produces the same Game log for the same Decklist and seed", () => {
    expect(playGame({ seed: 42 })).toEqual(playGame({ seed: 42 }));
  });

  it("shuffles the library differently for a different seed", () => {
    expect(shuffleOf(playGame({ seed: 1 }))).not.toEqual(shuffleOf(playGame({ seed: 2 })));
  });

  it("shuffles every card except the commander into the library", () => {
    expect([...shuffleOf(playGame({ seed: 7 }))].sort()).toEqual([...DECK_CARDS].sort());
  });

  it("draws the opening hand and then one card a turn from the top of the shuffled library", () => {
    const log = playGame({ seed: 7, horizon: 3 });

    const drawn = log.events.flatMap((e) => (e.type === "draw" ? [e.card] : []));
    expect(drawn).toEqual(shuffleOf(log).slice(0, 7 + 3));
  });

  it("shuffles with a mulberry32 stream and a Fisher-Yates pass, pinned for seed 1", () => {
    // Worked out independently of the code: mulberry32(1) starts 0.62707..., 0.00273...
    expect(shuffleOf(playGame({ seed: 1 }))).toEqual([
      "Rhystic Study",
      "Cultivate",
      "Kodama's Reach",
      "Arcane Signet",
      "Æther Vial",
      "Swords to Plowshares",
      "Forest",
      "Counterspell",
      "Birds of Paradise",
      "Command Tower",
      "Lim-Dûl's Vault",
      "Jötun Grunt",
      "Lightning Bolt",
      "Sol Ring",
      "Brainstorm",
    ]);
  });

  it.each([0, -1, 1.5, Number.NaN])("rejects the invalid horizon %s", (horizon) => {
    expect(() => playGame({ horizon })).toThrow(`horizon must be a positive integer, got ${horizon}`);
  });

  it.each([-1, 1.5, 4294967296])("rejects the invalid seed %s", (seed) => {
    expect(() => playGame({ seed })).toThrow(`seed must be an integer from 0 to 4294967295, got ${seed}`);
  });

  it("fails clearly when the Horizon draws more cards than the library holds", () => {
    // 15 cards: the opening hand of 7 plus 8 turns of draws empties it, so turn 9 cannot draw.
    expect(() => playGame({ horizon: 9 })).toThrow("Cannot draw on turn 9: the library is empty");
  });

  it("asks the Player agent once a turn, showing the turn, its hand, the command zone and the library size", () => {
    const views: GameView[] = [];
    const playerAgent: PlayerAgent = {
      ...scriptedAgent(),
      chooseAction: (view) => {
        views.push(view);
        return { type: "pass" };
      },
    };

    collectBatch({
      decklist,
      config: { seed: 1, horizon: 3, games: 1 },
      deps: { cardCache, effects: new Map(), createPlayerAgent: () => playerAgent },
    });

    expect(views.map((v) => [v.turn, v.horizon, v.hand.length, v.commandZone.length, v.librarySize])).toEqual([
      [1, 3, 8, 1, 7],
      [2, 3, 9, 1, 6],
      [3, 3, 10, 1, 5],
    ]);
  });

  describe("London mulligan", () => {
    function playWithMulligans(mulligans: number) {
      const { gameLogs } = collectBatch({
        decklist,
        config: { seed: 1, horizon: 2, games: 1 },
        deps: {
          cardCache,
          effects: new Map(),
          createPlayerAgent: () => scriptedAgent([], { mulligans }),
        },
      });
      return gameLogs[0]!;
    }
    const opening = (log: GameLog) => log.events.filter((e) => e.turn === 0).map((e) => e.type);

    it("keeps the first opening hand when the Player agent keeps", () => {
      expect(opening(playWithMulligans(0))).toEqual(["setup", "shuffle", ...Array<string>(7).fill("draw"), "keep"]);
      expect(playWithMulligans(0).events.find((e) => e.type === "keep")).toMatchObject({ mulligansTaken: 0 });
    });

    it("takes the first mulligan free: redraws 7, bottoms nothing", () => {
      const log = playWithMulligans(1);

      expect(log.events.find((e) => e.type === "mulligan")).toMatchObject({ mulligansTaken: 1 });

      expect(opening(log)).toEqual([
        "setup",
        "shuffle",
        ...Array<string>(7).fill("draw"),
        "mulligan",
        "shuffle",
        ...Array<string>(7).fill("draw"),
        "keep",
      ]);
      expect(log.events.filter((e) => e.type === "bottom")).toEqual([]);
    });

    it("bottoms one card for the second mulligan, as chosen by the Player agent, and logs it", () => {
      const log = playWithMulligans(2);
      const shuffles = log.events.flatMap((e) => (e.type === "shuffle" ? [e.library] : []));
      const draws = log.events.flatMap((e) => (e.type === "draw" && e.turn === 0 ? [e.card] : []));
      const thirdHand = draws.slice(14, 21);
      const bottom = log.events.find((e) => e.type === "bottom");

      expect(shuffles).toHaveLength(3);
      expect(thirdHand).toEqual(shuffles[2]!.slice(0, 7));
      // The scripted agent bottoms the last cards of its hand.
      expect(bottom).toMatchObject({ turn: 0, cards: [thirdHand[6]] });
      expect(opening(log).slice(-2)).toEqual(["keep", "bottom"]);
    });

    it("puts the bottomed cards at the bottom of the library and draws the next card from the top", () => {
      const log = playWithMulligans(3);
      const shuffles = log.events.flatMap((e) => (e.type === "shuffle" ? [e.library] : []));
      const bottom = log.events.find((e) => e.type === "bottom");
      const turnOneDraw = log.events.find((e) => e.type === "draw" && e.turn === 1);

      if (bottom?.type !== "bottom") throw new Error("no bottom event");
      expect(bottom.cards).toHaveLength(2);
      expect(turnOneDraw).toMatchObject({ card: shuffles[3]![7] });
    });

    it("shows the hand after bottoming to the Player agent on turn 1", () => {
      const views: GameView[] = [];
      const playerAgent: PlayerAgent = {
        ...scriptedAgent([], { mulligans: 3 }),
        chooseAction: (view) => {
          views.push(view);
          return { type: "pass" };
        },
      };

      collectBatch({
        decklist,
        config: { seed: 1, horizon: 1, games: 1 },
        deps: { cardCache, effects: new Map(), createPlayerAgent: () => playerAgent },
      });

      // 7 drawn, 2 bottomed, then the turn 1 draw.
      expect(views[0]).toMatchObject({ turn: 1, librarySize: 15 - 6 });
      expect(views[0]!.hand).toHaveLength(6);
    });

    it("produces an identical, predictable Game log for the same seed and mulligans", () => {
      expect(playWithMulligans(3)).toEqual(playWithMulligans(3));
    });

    it("shows the Player agent the mulligans taken so far at each decision", () => {
      const seen: number[] = [];
      const playerAgent: PlayerAgent = {
        ...scriptedAgent([], { mulligans: 2 }),
        chooseMulligan: (view) => {
          seen.push(view.mulligansTaken);
          return seen.length <= 2 ? "mulligan" : "keep";
        },
      };

      collectBatch({
        decklist,
        config: { seed: 1, horizon: 1, games: 1 },
        deps: { cardCache, effects: new Map(), createPlayerAgent: () => playerAgent },
      });

      expect(seen).toEqual([0, 1, 2]);
    });
  });
});

describe("runBatch turn rules", () => {
  const rulesDecklist = parseDecklist(
    readFileSync(fileURLToPath(new URL("./fixtures/rules-decklist.txt", import.meta.url)), "utf8"),
  );
  const PASS: Action = { type: "pass" };

  /** Plays the rules-fixture deck with a scripted Player agent; returns the rules engine events, minus turn bookkeeping. */
  function play(seed: number, horizon: number, actions: Action[]) {
    const { gameLogs } = collectBatch({
      decklist: rulesDecklist,
      config: { seed, horizon, games: 1 },
      deps: { cardCache, effects: new Map(), createPlayerAgent: () => scriptedAgent(actions) },
    });
    const bookkeeping = ["setup", "shuffle", "draw", "keep", "turn-start", "turn-end", "decision", "pass"];
    return gameLogs[0]!.events.filter((e) => !bookkeeping.includes(e.type));
  }

  // Seed 14: opening hand Forest, Birds of Paradise, Rhystic Study, Jötun Grunt, Forest, Thornwood Falls, Forest;
  // then draws Sol Ring, Brainstorm, Forest, Forest.
  it("allows one land drop a turn", () => {
    const events = play(14, 2, [
      { type: "play-land", card: "Forest" },
      { type: "play-land", card: "Forest" },
      PASS,
      { type: "play-land", card: "Forest" },
    ]);

    expect(events.map((e) => [e.turn, e.type])).toEqual([
      [1, "play-land"],
      [1, "illegal-action"],
      [2, "play-land"],
    ]);
    expect(events[1]).toMatchObject({ card: "Forest", reason: "a land was already played this turn" });
  });

  it("keeps a land that entered tapped from paying for a spell until the next turn", () => {
    const events = play(14, 2, [
      { type: "play-land", card: "Thornwood Falls" },
      { type: "cast", card: "Birds of Paradise" },
      PASS,
      { type: "cast", card: "Birds of Paradise" },
    ]);

    expect(events[0]).toMatchObject({ type: "play-land", card: "Thornwood Falls", tapped: true });
    expect(events[1]).toMatchObject({ type: "illegal-action", turn: 1, reason: "cannot pay {G}" });
    expect(events.slice(2).map((e) => [e.turn, e.type])).toEqual([
      [2, "mana-spent"],
      [2, "cast"],
    ]);
  });

  it("casts a card only if its mana cost can be paid, logging each mana spent", () => {
    const events = play(14, 1, [
      { type: "play-land", card: "Forest" },
      { type: "cast", card: "Rhystic Study" },
      { type: "cast", card: "Birds of Paradise" },
      { type: "cast", card: "Jötun Grunt" },
    ]);

    expect(events.map((e) => e.type)).toEqual(["play-land", "illegal-action", "mana-spent", "cast", "illegal-action"]);
    expect(events[1]).toMatchObject({ card: "Rhystic Study", reason: "cannot pay {2}{U}" });
    expect(events[2]).toMatchObject({ source: "Forest", mana: "G" });
    expect(events[3]).toMatchObject({
      card: "Birds of Paradise",
      manaCost: "{G}",
      destination: "battlefield",
      from: "hand",
    });
    expect(events[4]).toMatchObject({ card: "Jötun Grunt", reason: "cannot pay {1}{W}" });
  });

  it("pays coloured and generic costs from different lands", () => {
    // Seed 15: opening hand Counterspell, Command Tower, Birds of Paradise, Brainstorm, Forest, Forest, Jötun Grunt.
    const events = play(15, 2, [
      { type: "play-land", card: "Forest" },
      PASS,
      { type: "play-land", card: "Command Tower" },
      { type: "cast", card: "Jötun Grunt" },
    ]);

    const spent = events.flatMap((e) => (e.type === "mana-spent" ? [[e.source, e.mana]] : [])).sort();
    expect(spent).toEqual([
      ["Command Tower", "W"],
      ["Forest", "G"],
    ]);
    expect(events.at(-1)).toMatchObject({ type: "cast", card: "Jötun Grunt", manaCost: "{1}{W}" });
  });

  it("sends a spell that is not a permanent to the graveyard", () => {
    const events = play(15, 1, [
      { type: "play-land", card: "Command Tower" },
      { type: "cast", card: "Brainstorm" },
    ]);

    expect(events.at(-1)).toMatchObject({ type: "cast", card: "Brainstorm", destination: "graveyard" });
  });

  it.each([
    [
      "a card that is not in hand or the command zone",
      { type: "cast", card: "Counterspell" },
      "Counterspell is not in hand or the command zone",
    ],
    [
      "a commander that cannot be paid for",
      { type: "cast", card: "Atraxa, Praetors' Voice" },
      "cannot pay {G}{W}{U}{B}",
    ],
    ["a land", { type: "cast", card: "Forest" }, "Forest is a land, so it is played rather than cast"],
  ] satisfies [string, Action, string][])("rejects casting %s", (_, action, reason) => {
    expect(play(14, 1, [action])).toMatchObject([{ type: "illegal-action", reason }]);
  });

  it("rejects playing a card that is not a land", () => {
    expect(play(14, 1, [{ type: "play-land", card: "Birds of Paradise" }])).toMatchObject([
      { type: "illegal-action", reason: "Birds of Paradise is not a land" },
    ]);
  });

  it("stops a creature attacking or using a tap ability on the turn it enters, but not on a later turn", () => {
    const events = play(14, 2, [
      { type: "play-land", card: "Forest" },
      { type: "cast", card: "Birds of Paradise" },
      { type: "attack", card: "Birds of Paradise" },
      { type: "activate", card: "Birds of Paradise" },
      PASS,
      { type: "attack", card: "Birds of Paradise" },
    ]);

    const rest = events.slice(3);
    expect(rest.map((e) => [e.turn, e.type])).toEqual([
      [1, "illegal-action"],
      [1, "illegal-action"],
      [2, "attack"],
    ]);
    expect(rest[0]).toMatchObject({ reason: "Birds of Paradise has summoning sickness" });
  });

  it("lets a non-creature permanent use its tap ability the turn it enters", () => {
    // Seed 14 draws Sol Ring on turn 1; it costs {1}.
    const events = play(14, 1, [
      { type: "play-land", card: "Forest" },
      { type: "cast", card: "Sol Ring" },
      { type: "activate", card: "Sol Ring" },
    ]);

    expect(events.at(-1)).toMatchObject({ type: "activate", card: "Sol Ring" });
  });

  it("logs each Player agent decision before the rules engine events it causes", () => {
    const { gameLogs } = collectBatch({
      decklist: rulesDecklist,
      config: { seed: 14, horizon: 1, games: 1 },
      deps: {
        cardCache,
        effects: new Map(),
        createPlayerAgent: () => scriptedAgent([{ type: "play-land", card: "Forest" }]),
      },
    });

    const turn = gameLogs[0]!.events.filter((e) => e.turn === 1).map((e) => e.type);
    expect(turn).toEqual(["turn-start", "draw", "decision", "play-land", "pass", "turn-end"]);
    expect(gameLogs[0]!.events.find((e) => e.type === "decision")).toMatchObject({
      action: { type: "play-land", card: "Forest" },
    });
  });

  it("shows the Player agent its battlefield and whether the land drop is used", () => {
    const views: GameView[] = [];
    const agent = scriptedAgent([
      { type: "play-land", card: "Forest" },
      { type: "cast", card: "Birds of Paradise" },
      PASS,
    ]);
    const playerAgent: PlayerAgent = {
      ...agent,
      chooseAction: (view) => {
        views.push(view);
        return agent.chooseAction(view);
      },
    };

    collectBatch({
      decklist: rulesDecklist,
      config: { seed: 14, horizon: 2, games: 1 },
      deps: { cardCache, effects: new Map(), createPlayerAgent: () => playerAgent },
    });

    const seen = views.map((v) => [v.landPlayed, v.battlefield.map((p) => [p.card.name, p.tapped, p.summoningSick])]);
    expect(seen).toEqual([
      [false, []],
      [true, [["Forest", false, false]]],
      [
        true,
        [
          ["Forest", true, false],
          ["Birds of Paradise", false, true],
        ],
      ],
      [
        false,
        [
          ["Forest", false, false],
          ["Birds of Paradise", false, false],
        ],
      ],
    ]);
  });
});

describe("runBatch commanders", () => {
  const readDecklist = (name: string) =>
    parseDecklist(readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8"));
  const commanderDecklist = readDecklist("commander-decklist.txt");
  const FOREST: Action = { type: "play-land", card: "Forest" };
  const PASS: Action = { type: "pass" };
  const CAST_MARWYN: Action = { type: "cast", card: "Marwyn, the Nurturer" };

  /** Plays the Marwyn fixture deck, recording the Game view at each decision. */
  function play(seed: number, horizon: number, actions: Action[]) {
    const views: GameView[] = [];
    const agent = scriptedAgent(actions);
    const playerAgent: PlayerAgent = {
      ...agent,
      chooseAction: (view) => {
        views.push(view);
        return agent.chooseAction(view);
      },
    };
    const { gameLogs } = collectBatch({
      decklist: commanderDecklist,
      config: { seed, horizon, games: 1 },
      deps: { cardCache, effects: new Map(), createPlayerAgent: () => playerAgent },
    });
    return { log: gameLogs[0]!, views };
  }

  it("starts the commander in the command zone with no commander tax, not in the library", () => {
    const { log, views } = play(2, 1, []);

    expect(shuffleOf(log)).not.toContain("Marwyn, the Nurturer");
    expect(views[0]!.commandZone.map((c) => [c.card.name, c.tax])).toEqual([["Marwyn, the Nurturer", 0]]);
  });

  // Seed 2: the opening hand holds five Forests, so a Forest can be played each turn.
  it("casts the commander from the command zone once its mana cost can be paid", () => {
    const { log, views } = play(2, 3, [FOREST, CAST_MARWYN, PASS, FOREST, PASS, FOREST, CAST_MARWYN]);
    const events = log.events.filter((e) => ["cast", "illegal-action", "mana-spent"].includes(e.type));

    expect(events.map((e) => [e.turn, e.type])).toEqual([
      [1, "illegal-action"],
      [3, "mana-spent"],
      [3, "mana-spent"],
      [3, "mana-spent"],
      [3, "cast"],
    ]);
    expect(events[0]).toMatchObject({ card: "Marwyn, the Nurturer", reason: "cannot pay {2}{G}" });
    expect(events.at(-1)).toMatchObject({
      card: "Marwyn, the Nurturer",
      manaCost: "{2}{G}",
      destination: "battlefield",
      from: "command-zone",
      commanderTax: 0,
    });
    const last = views.at(-1)!;
    expect(last.commandZone).toEqual([]);
    expect(last.battlefield.map((p) => [p.card.name, p.summoningSick])).toContainEqual(["Marwyn, the Nurturer", true]);
  });

  // Seed 2: the opening hand is five Forests, Cultivate and Sol Ring; then draws Forest, Æther Vial and Arcane Signet.
  it("shows the Player agent what untapped lands can pay for now, from hand and the command zone", () => {
    const { views } = play(2, 3, [FOREST, PASS, FOREST, PASS, FOREST, PASS]);
    const castable = (view: GameView) => view.castable.map((c) => [c.card.name, c.manaToPay]);

    expect(castable(views[0]!)).toEqual([]);
    expect(castable(views[1]!)).toEqual([["Sol Ring", 1]]);
    expect(castable(views.at(-1)!)).toEqual([
      ["Cultivate", 3],
      ["Sol Ring", 1],
      ["Æther Vial", 1],
      ["Arcane Signet", 2],
      ["Marwyn, the Nurturer", 3],
    ]);
  });

  it("starts both partner commanders in the command zone, each with no commander tax", () => {
    const partners = readDecklist("partner-decklist.txt");
    const views: GameView[] = [];
    const playerAgent: PlayerAgent = {
      ...scriptedAgent(),
      chooseAction: (view) => {
        views.push(view);
        return { type: "pass" };
      },
    };

    const { gameLogs } = collectBatch({
      decklist: partners,
      config: { seed: 1, horizon: 1, games: 1 },
      deps: { cardCache, effects: new Map(), createPlayerAgent: () => playerAgent },
    });

    expect(gameLogs[0]!.events[0]).toMatchObject({ commanders: ["Thrasios, Triton Hero", "Tymna the Weaver"] });
    expect(views[0]!.commandZone.map((c) => [c.card.name, c.tax])).toEqual([
      ["Thrasios, Triton Hero", 0],
      ["Tymna the Weaver", 0],
    ]);
  });
});

describe("runBatch with the heuristic Player agent", () => {
  // Seed 2: the opening hand is five Forests, Cultivate and Sol Ring; then draws Forest, Æther Vial, Arcane Signet,
  // Birds of Paradise, Forest, Forest. Worked by hand: keep (five lands), then a Forest every turn, spending the
  // lands on the commander first and otherwise on the costliest card that fits.
  it("plays a land and casts what it can afford each turn, the commander first, without an illegal action", () => {
    const decklist = parseDecklist(
      readFileSync(fileURLToPath(new URL("./fixtures/commander-decklist.txt", import.meta.url)), "utf8"),
    );
    const { gameLogs } = collectBatch({
      decklist,
      config: { seed: 2, horizon: 6, games: 1 },
      deps: { cardCache, effects: new Map(), createPlayerAgent: () => heuristicAgent() },
    });
    const events = gameLogs[0]!.events;

    expect(events.filter((e) => ["mulligan", "illegal-action"].includes(e.type))).toEqual([]);
    const plays = events.flatMap((e) =>
      e.type === "play-land" || e.type === "cast" ? [[e.turn, e.type, e.card]] : [],
    );
    expect(plays).toEqual([
      [1, "play-land", "Forest"],
      [1, "cast", "Sol Ring"],
      [2, "play-land", "Forest"],
      [2, "cast", "Æther Vial"],
      [3, "play-land", "Forest"],
      [3, "cast", "Marwyn, the Nurturer"],
      [4, "play-land", "Forest"],
      [4, "cast", "Cultivate"],
      [4, "cast", "Birds of Paradise"],
      [5, "play-land", "Forest"],
      [5, "cast", "Arcane Signet"],
      [6, "play-land", "Forest"],
    ]);
  });
});

describe("runBatch with several Games", () => {
  const setupSeeds = (gameLogs: GameLog[]) =>
    gameLogs.map((log) => {
      const setup = log.events[0];
      if (setup?.type !== "setup") throw new Error("no setup event in the Game log");
      return setup.seed;
    });

  function playBatch(config: { seed: number; games: number }, createPlayerAgent = () => scriptedAgent()) {
    return collectBatch({
      decklist,
      config: { horizon: 2, ...config },
      deps: { cardCache, effects: new Map(), createPlayerAgent },
    });
  }

  it("plays the configured number of Games, each seeded one higher than the last from the Batch seed", () => {
    const { seed, gameLogs } = playBatch({ seed: 5, games: 3 });

    expect(seed).toBe(5);
    expect(setupSeeds(gameLogs)).toEqual([5, 6, 7]);
  });

  it("records each Game's place in its Batch and the Horizon in its setup event", () => {
    const { gameLogs } = playBatch({ seed: 5, games: 3 });

    expect(gameLogs.map((log) => log.events[0])).toMatchObject([
      { gameNumber: 1, seed: 5, horizon: 2 },
      { gameNumber: 2, seed: 6, horizon: 2 },
      { gameNumber: 3, seed: 7, horizon: 2 },
    ]);
  });

  it("wraps a Game seed past the largest seed back to 0", () => {
    expect(setupSeeds(playBatch({ seed: MAX_SEED - 1, games: 3 }).gameLogs)).toEqual([MAX_SEED - 1, MAX_SEED, 0]);
  });

  it("plays each Game exactly as a one-Game Batch with that Game's seed would", () => {
    const { gameLogs } = playBatch({ seed: 5, games: 3 });
    const replay = playBatch({ seed: 7, games: 1 }).gameLogs[0]!;

    // Only the setup event differs: it names the Game's place in its Batch.
    expect(gameLogs[2]!.events[0]).toEqual({ ...replay.events[0], gameNumber: 3 });
    expect(gameLogs[2]!.events.slice(1)).toEqual(replay.events.slice(1));
  });

  it("produces the same Game logs for the same Decklist and Batch seed", () => {
    expect(playBatch({ seed: 9, games: 4 })).toEqual(playBatch({ seed: 9, games: 4 }));
  });

  it("gives every Game a fresh Player agent, so a script replays from its start in each Game", () => {
    const { gameLogs } = playBatch({ seed: 1, games: 3 }, () => scriptedAgent([{ type: "play-land", card: "Forest" }]));

    expect(gameLogs.map((log) => log.events.filter((e) => e.type === "decision"))).toEqual(
      [0, 1, 2].map(() => [expect.objectContaining({ turn: 1, action: { type: "play-land", card: "Forest" } })]),
    );
  });

  it("hands each Game log over as soon as its Game ends, before the next Game starts, and keeps none itself", () => {
    const order: string[] = [];
    const result = runBatch({
      decklist,
      config: { seed: 5, horizon: 1, games: 2 },
      deps: {
        cardCache,
        effects: new Map(),
        createPlayerAgent: () => {
          order.push("Game starts");
          return scriptedAgent();
        },
        onGameLog: (log) => order.push(`Game log ${log.events[0]?.type === "setup" ? log.events[0].gameNumber : "?"}`),
      },
    });

    expect(order).toEqual(["Game starts", "Game log 1", "Game starts", "Game log 2"]);
    expect(result).toEqual({ seed: 5 });
  });

  it("has handed over the Game logs of the Games before one that fails", () => {
    const handed: GameLog[] = [];
    let agents = 0;
    const failsInSecondGame = (): PlayerAgent => {
      agents++;
      if (agents < 2) return scriptedAgent();
      return { ...scriptedAgent(), chooseAction: () => ({ type: "attack", card: "Forest" }) };
    };

    expect(() =>
      runBatch({
        decklist,
        config: { seed: 5, horizon: 1, games: 3 },
        deps: {
          cardCache,
          effects: new Map(),
          createPlayerAgent: failsInSecondGame,
          onGameLog: (log) => handed.push(log),
        },
      }),
    ).toThrow("Game 2 of 3 (seed 6) failed");
    expect(handed).toHaveLength(1);
  });

  it.each([0, -1, 1.5, Number.NaN, MAX_GAMES + 1])("rejects the invalid number of Games %s", (games) => {
    expect(() => playBatch({ seed: 1, games })).toThrow(
      `games must be an integer from 1 to ${MAX_GAMES}, got ${games}`,
    );
  });

  it("names the Game and its seed when a Game fails, so it can be replayed on its own", () => {
    const neverPasses = (): PlayerAgent => ({
      ...scriptedAgent(),
      chooseAction: () => ({ type: "attack", card: "Forest" }),
    });

    expect(() => playBatch({ seed: 5, games: 3 }, neverPasses)).toThrow(
      `Game 1 of 3 (seed 5) failed: The Player agent took ${MAX_ACTIONS_PER_TURN} actions on turn 1 without passing`,
    );
  });
});

describe("runBatch card effects", () => {
  const read = (name: string) => readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8");
  const effectsDecklist = parseDecklist(read("effects-decklist.txt"));

  /** The effects of the cards of the effects fixture deck, from recorded translations; no LLM is called. */
  const effectsOf = (translations: Record<string, unknown>) =>
    prepareEffects({
      resolved: resolveDecklist(effectsDecklist, cardCache),
      translator: recordedTranslator(translations),
    });

  /** Effect translations recorded for the cards of the effects fixture deck; no LLM is called. */
  const recordings = JSON.parse(read("effect-translations.json")) as Record<string, unknown>;
  const PASS: Action = { type: "pass" };
  const land = (card: string): Action => ({ type: "play-land", card });
  const cast = (card: string): Action => ({ type: "cast", card });

  interface Play {
    seed: number;
    horizon: number;
    actions: Action[];
    translations?: Record<string, unknown>;
  }

  /** Plays the effects fixture deck with recorded translations, recording the Game view at each decision. */
  async function play({ seed, horizon, actions, translations = recordings }: Play) {
    const views: GameView[] = [];
    const agent = scriptedAgent(actions);
    const playerAgent: PlayerAgent = {
      ...agent,
      chooseAction: (view) => {
        views.push(view);
        return agent.chooseAction(view);
      },
    };
    const { gameLogs } = collectBatch({
      decklist: effectsDecklist,
      config: { seed, horizon, games: 1 },
      deps: { cardCache, effects: await effectsOf(translations), createPlayerAgent: () => playerAgent },
    });
    return { events: gameLogs[0]!.events, views };
  }

  /** Each card cast, with the mana spent on it as sorted [source, mana] pairs. */
  function payments(events: GameLog["events"]) {
    const paid: [string, string[][]][] = [];
    let pending: string[][] = [];
    for (const event of events) {
      if (event.type === "mana-spent") pending.push([event.source, event.mana]);
      if (event.type === "cast") {
        paid.push([event.card, pending.sort()]);
        pending = [];
      }
    }
    return paid;
  }

  /** The events that follow the cast of a card, up to the next decision or pass. */
  function afterCast(events: GameLog["events"], card: string) {
    const at = events.findIndex((e) => e.type === "cast" && e.card === card);
    const end = events.findIndex((e, i) => i > at && (e.type === "decision" || e.type === "pass"));
    return events.slice(at + 1, end);
  }

  const illegal = (events: GameLog["events"]) => events.filter((e) => e.type === "illegal-action");

  it("records the unsupported, ignored-parts and opponent-facing cards, with their reasons, before the Game starts", async () => {
    const { events } = await play({ seed: 3, horizon: 1, actions: [] });
    const setup = events.filter((e) => e.turn === 0 && !["draw", "keep"].includes(e.type));

    expect(setup.map((e) => e.type)).toEqual([
      "setup",
      "ignored-parts-card",
      "unsupported-card",
      "opponent-facing-card",
      "unsupported-card",
      "shuffle",
    ]);
    expect(setup[1]).toMatchObject({ card: "Birds of Paradise", parts: ["Flying"] });
    expect(setup[2]).toMatchObject({
      card: "Brainstorm",
      reason: "does not fit the schema",
      detail: "puts two cards from the hand on top of the library",
    });
    expect(setup[3]).toMatchObject({
      card: "Rhystic Study",
      parts: ["Whenever an opponent casts a spell, you may draw a card unless that player pays {1}."],
    });
    expect(setup[4]).toMatchObject({
      card: "Jötun Grunt",
      reason: "translation failed validation",
      detail: 'faces[0].description.onResolve[0].type must be one of "draw", "search-library", "put-onto-battlefield"',
    });
  });

  // Seed 29: opening hand Arcane Signet, Forest, Sol Ring, Forest, Island, Forest, Birds of Paradise;
  // then draws Island, Divination, Forest, Rhystic Study.
  it("pays with the mana that ramp permanents add: two colourless from Sol Ring, a commander colour from Arcane Signet", async () => {
    const { events } = await play({
      seed: 29,
      horizon: 2,
      actions: [land("Forest"), cast("Sol Ring"), PASS, land("Forest"), cast("Arcane Signet"), cast("Divination")],
    });

    expect(illegal(events)).toEqual([]);
    expect(payments(events)).toEqual([
      ["Sol Ring", [["Forest", "G"]]],
      [
        "Arcane Signet",
        [
          ["Sol Ring", "C"],
          ["Sol Ring", "C"],
        ],
      ],
      [
        "Divination",
        [
          ["Arcane Signet", "U"],
          ["Forest", "G"],
          ["Forest", "G"],
        ],
      ],
    ]);
  });

  it("draws the cards a card-draw spell says, paying with a mana creature once it has lost summoning sickness", async () => {
    const { events } = await play({
      seed: 29,
      horizon: 2,
      actions: [land("Forest"), cast("Birds of Paradise"), cast("Sol Ring"), PASS, land("Island"), cast("Divination")],
    });

    expect(illegal(events)).toEqual([expect.objectContaining({ turn: 1, card: "Sol Ring", reason: "cannot pay {1}" })]);
    expect(payments(events).at(-1)).toEqual([
      "Divination",
      [
        ["Birds of Paradise", "W"],
        ["Forest", "G"],
        ["Island", "U"],
      ],
    ]);
    expect(afterCast(events, "Divination").map((e) => [e.type, "card" in e ? e.card : undefined])).toEqual([
      ["draw", "Forest"],
      ["draw", "Rhystic Study"],
    ]);
  });

  // Seed 13: opening hand Island, Arcane Signet, Forest, Birds of Paradise, Forest, Cultivate, Forest; then draws
  // Jötun Grunt and Forest, leaving Island, Rhystic Study, Forest, Brainstorm, Divination, Growth Spiral, Forest,
  // Forest, Forest, Sol Ring in the library.
  it("searches the library for basic lands, puts one onto the battlefield tapped and one into the hand, then shuffles", async () => {
    const { events, views } = await play({
      seed: 13,
      horizon: 2,
      actions: [land("Forest"), cast("Birds of Paradise"), PASS, land("Forest"), cast("Cultivate"), PASS],
    });
    const after = afterCast(events, "Cultivate");

    expect(illegal(events)).toEqual([]);
    expect(after.map((e) => e.type)).toEqual(["search-library", "put-onto-battlefield", "put-into-hand", "shuffle"]);
    expect(after[0]).toMatchObject({ turn: 2, card: "Cultivate", found: ["Island", "Forest"] });
    expect(after[1]).toMatchObject({ card: "Island", from: "library", tapped: true });
    expect(after[2]).toMatchObject({ card: "Forest", from: "library" });
    const shuffle = after[3]!;
    const shuffled = shuffle.type === "shuffle" ? shuffle.library : [];
    expect([...shuffled].sort()).toEqual(
      ["Rhystic Study", "Brainstorm", "Divination", "Growth Spiral", "Forest", "Forest", "Forest", "Sol Ring"].sort(),
    );
    const last = views.at(-1)!;
    expect(last.librarySize).toBe(8);
    expect(last.battlefield.map((p) => [p.card.name, p.tapped])).toContainEqual(["Island", true]);
    // The Forest found by the search is last.
    expect(last.hand.map((c) => c.name)).toEqual([
      "Island",
      "Arcane Signet",
      "Forest",
      "Jötun Grunt",
      "Forest",
      "Forest",
    ]);
  });

  // Seed 15: opening hand Growth Spiral, Island, Brainstorm, Forest, Forest, Jötun Grunt, Sol Ring; then draws
  // Forest and Cultivate, with Arcane Signet next.
  it("puts a land from the hand onto the battlefield untapped, ready to pay for another spell", async () => {
    const { events } = await play({
      seed: 15,
      horizon: 2,
      actions: [land("Island"), PASS, land("Forest"), cast("Growth Spiral"), cast("Sol Ring")],
    });

    expect(illegal(events)).toEqual([]);
    expect(afterCast(events, "Growth Spiral").map((e) => [e.type, "card" in e ? e.card : undefined])).toEqual([
      ["draw", "Arcane Signet"],
      ["put-onto-battlefield", "Forest"],
    ]);
    expect(afterCast(events, "Growth Spiral")[1]).toMatchObject({ from: "hand", tapped: false });
    expect(payments(events).at(-1)).toEqual(["Sol Ring", [["Forest", "G"]]]);
  });

  // Seed 12: opening hand Island, Forest, Rhystic Study, Sol Ring, Jötun Grunt, Forest, Divination; draws Birds.
  it("casts an opponent-facing card whose opponent-facing part does nothing, noting it rather than marking it unsupported", async () => {
    const { events, views } = await play({
      seed: 12,
      horizon: 2,
      actions: [land("Island"), cast("Sol Ring"), PASS, land("Forest"), cast("Rhystic Study"), PASS],
    });

    expect(illegal(events)).toEqual([]);
    const unsupported = events.flatMap((e) => (e.type === "unsupported-card" ? [e.card] : []));
    expect(unsupported).not.toContain("Rhystic Study");
    expect(events.find((e) => e.type === "opponent-facing-card")).toMatchObject({ card: "Rhystic Study" });
    expect(events.find((e) => e.type === "cast" && e.card === "Rhystic Study")).toMatchObject({
      destination: "battlefield",
    });
    expect(afterCast(events, "Rhystic Study")).toEqual([]);
    expect(views.at(-1)!.battlefield.map((p) => p.card.name)).toContain("Rhystic Study");
  });

  it.each([
    [3, "Brainstorm", "does not fit the schema"],
    [12, "Jötun Grunt", "translation failed validation"],
  ])(
    "with seed %s, refuses to cast the unsupported card %s, leaving the Game unchanged",
    async (seed, card, reason) => {
      const { events, views } = await play({ seed, horizon: 1, actions: [land("Island"), cast(card)] });

      expect(illegal(events)).toEqual([
        expect.objectContaining({ action: "cast", card, reason: `${card} is an unsupported card: ${reason}` }),
      ]);
      expect(events.filter((e) => e.type === "mana-spent")).toEqual([]);
      const last = views.at(-1)!;
      expect(last.hand.map((c) => c.name)).toContain(card);
      expect(last.battlefield.map((p) => [p.card.name, p.tapped])).toEqual([["Island", false]]);
      expect(last.castable.map((c) => c.card.name)).toEqual(["Sol Ring"]);
    },
  );

  it("refuses to play a land whose effect does not fit the schema", async () => {
    const translations = { ...recordings, Forest: oneFace({ fits: false, why: "a recorded test translation" }) };
    const { events } = await play({ seed: 29, horizon: 1, actions: [land("Forest")], translations });

    expect(illegal(events)).toEqual([
      expect.objectContaining({
        action: "play-land",
        card: "Forest",
        reason: "Forest is an unsupported card: does not fit the schema",
      }),
    ]);
  });

  it("puts a permanent whose translation says it enters tapped onto the battlefield tapped", async () => {
    const solRing = { onResolve: [], tapForMana: ["C", "C"], entersTapped: true, opponentFacing: [], ignoredParts: [] };
    const translations = { ...recordings, "Sol Ring": oneFace({ fits: true, description: solRing }) };
    const { views } = await play({
      seed: 12,
      horizon: 2,
      actions: [land("Island"), cast("Sol Ring"), PASS],
      translations,
    });

    const solRingTapped = (view: GameView) => view.battlefield.find((p) => p.card.name === "Sol Ring")?.tapped;
    expect(views.map((v) => [v.turn, solRingTapped(v)])).toEqual([
      [1, undefined],
      [1, undefined],
      [1, true],
      [2, false],
    ]);
  });

  /** A recorded translation of a card with one face. */
  const oneFace = (face: object) => ({ faces: [face] });

  /** A recorded translation for a land that draws a card as it enters and taps for the colour. */
  const drawingLand = (colour: string) =>
    oneFace({
      fits: true,
      description: {
        onResolve: [{ type: "draw", count: 1 }],
        tapForMana: [colour],
        entersTapped: false,
        opponentFacing: [],
        ignoredParts: [],
      },
    });

  it("carries out the effects of a land as it is played", async () => {
    const translations = { ...recordings, Forest: drawingLand("G") };
    const { events } = await play({ seed: 29, horizon: 1, actions: [land("Forest")], translations });

    const at = events.findIndex((e) => e.type === "play-land");
    expect(events.slice(at, at + 2).map((e) => [e.type, "card" in e ? e.card : undefined])).toEqual([
      ["play-land", "Forest"],
      ["draw", "Divination"],
    ]);
  });

  it("carries out the effects of a land that a search puts onto the battlefield", async () => {
    const translations = { ...recordings, Island: drawingLand("U") };
    const actions = [land("Forest"), cast("Birds of Paradise"), PASS, land("Forest"), cast("Cultivate"), PASS];
    const { events } = await play({ seed: 13, horizon: 2, actions, translations });

    expect(afterCast(events, "Cultivate").map((e) => [e.type, "card" in e ? e.card : undefined])).toEqual([
      ["search-library", "Cultivate"],
      ["put-onto-battlefield", "Island"],
      ["draw", "Rhystic Study"],
      ["put-into-hand", "Forest"],
      ["shuffle", undefined],
    ]);
  });

  it("carries out the effects of a land that is put onto the battlefield from the hand", async () => {
    const translations = { ...recordings, Forest: drawingLand("G") };
    const { events } = await play({
      seed: 15,
      horizon: 2,
      actions: [land("Island"), PASS, land("Forest"), cast("Growth Spiral")],
      translations,
    });

    const types = afterCast(events, "Growth Spiral").map((e) => [e.type, "card" in e ? e.card : undefined]);
    // Growth Spiral's own draw, then the draw of the Forest as it enters (the Forest played earlier drew Arcane Signet).
    expect(types).toEqual([
      ["draw", "Forest"],
      ["put-onto-battlefield", "Forest"],
      ["draw", "Divination"],
    ]);
  });

  it("does not fetch an unsupported card with a search, taking the next matching card instead", async () => {
    const translations = { ...recordings, Island: oneFace({ fits: false, why: "a recorded test translation" }) };
    const actions = [land("Forest"), cast("Birds of Paradise"), PASS, land("Forest"), cast("Cultivate"), PASS];
    const { events } = await play({ seed: 13, horizon: 2, actions, translations });

    expect(illegal(events)).toEqual([]);
    expect(afterCast(events, "Cultivate")[0]).toMatchObject({ type: "search-library", found: ["Forest", "Forest"] });
  });

  it("finds only the matching cards the library holds when a search asks for more", async () => {
    const search = {
      type: "search-library",
      filter: "basic-land",
      put: Array.from({ length: 7 }, () => ({ zone: "hand" })),
    };
    const cultivate = {
      onResolve: [search],
      tapForMana: [],
      entersTapped: false,
      opponentFacing: [],
      ignoredParts: [],
    };
    const translations = { ...recordings, Cultivate: oneFace({ fits: true, description: cultivate }) };
    const actions = [land("Forest"), cast("Birds of Paradise"), PASS, land("Forest"), cast("Cultivate"), PASS];
    const { events } = await play({ seed: 13, horizon: 2, actions, translations });

    // Seed 13's library holds five basic lands (Island and four Forests) when Cultivate resolves.
    const after = afterCast(events, "Cultivate");
    expect(after[0]).toMatchObject({
      type: "search-library",
      found: ["Island", "Forest", "Forest", "Forest", "Forest"],
    });
    expect(after.filter((e) => e.type === "put-into-hand")).toHaveLength(5);
  });

  it("puts only the matching lands the hand holds onto the battlefield when it asks for more", async () => {
    const put = { type: "put-onto-battlefield", from: "hand", filter: "land", count: 9, tapped: false };
    const spiral = { onResolve: [put], tapForMana: [], entersTapped: false, opponentFacing: [], ignoredParts: [] };
    const translations = { ...recordings, "Growth Spiral": oneFace({ fits: true, description: spiral }) };
    const actions = [land("Island"), PASS, land("Forest"), cast("Growth Spiral")];
    const { events } = await play({ seed: 15, horizon: 2, actions, translations });

    // Seed 15: Island and one Forest are played, leaving two Forests in the hand.
    const after = afterCast(events, "Growth Spiral");
    expect(after.map((e) => [e.type, "card" in e ? e.card : undefined])).toEqual([
      ["put-onto-battlefield", "Forest"],
      ["put-onto-battlefield", "Forest"],
    ]);
  });
});

describe("runBatch cast events", () => {
  const castDecklist = parseDecklist(
    readFileSync(fileURLToPath(new URL("./fixtures/cast-events-decklist.txt", import.meta.url)), "utf8"),
  );

  /** Every spell the heuristic player casts in six turns, by which the whole fixture deck has been drawn. */
  function casts() {
    const { gameLogs } = collectBatch({
      decklist: castDecklist,
      config: { seed: 1, horizon: 6, games: 1 },
      deps: { cardCache, effects: new Map(), createPlayerAgent: () => heuristicAgent() },
    });
    return gameLogs[0]!.events.filter((e) => e.type === "cast").sort((a, b) => a.card.localeCompare(b.card));
  }

  it("records each spell's mana value, counting only the front half of a split card", () => {
    expect(casts().map((e) => [e.card, e.manaValue])).toEqual([
      ["Cultivate", 3],
      ["Fire // Ice", 2],
      ["Lightning Bolt", 1],
      ["Marwyn, the Nurturer", 3],
      ["Ornithopter", 0],
      ["Sol Ring", 1],
    ]);
  });

  it("records each spell's card types without its supertypes or subtypes", () => {
    expect(casts().map((e) => [e.card, e.cardTypes])).toEqual([
      ["Cultivate", ["Sorcery"]],
      ["Fire // Ice", ["Instant"]],
      ["Lightning Bolt", ["Instant"]],
      ["Marwyn, the Nurturer", ["Creature"]],
      ["Ornithopter", ["Artifact", "Creature"]],
      ["Sol Ring", ["Artifact"]],
    ]);
  });
});

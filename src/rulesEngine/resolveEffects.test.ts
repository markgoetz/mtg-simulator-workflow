import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import type { CardEffects, Effect } from "../effectSchema/index.js";
import { createGameLogRecorder } from "../gameLog/index.js";
import type Hand from "./Hand.js";
import type Permanent from "./Permanent.js";
import resolveEffects from "./resolveEffects.js";

function card(name: string, typeLine: string, oracleText = ""): CardData {
  return { name, layout: "normal", manaCost: "", typeLine, oracleText, colorIdentity: [], faces: [] };
}

const forest = card("Forest", "Basic Land — Forest");
const plains = card("Plains", "Basic Land — Plains");
const swamp = card("Swamp", "Basic Land — Swamp");
const command = card("Command Tower", "Land");
const tapland = card("Tranquil Cove", "Land", "Tranquil Cove enters tapped.");
const birds = card("Birds of Paradise", "Creature — Bird");
const cultivate = card("Cultivate", "Sorcery");

const supported = (onResolve: Effect[]): CardEffects => ({
  status: "supported",
  description: { onResolve, tapForMana: [], entersTapped: false, opponentFacing: [], ignoredParts: [] },
});

/** Runs the effects with a library, a hand and the given card effects, and returns what they changed. */
function run({
  effects,
  library = [],
  hand = [],
  cardEffects = new Map<string, CardEffects>(),
}: {
  effects: Effect[];
  library?: CardData[];
  hand?: CardData[];
  cardEffects?: Map<string, CardEffects>;
}) {
  const recorder = createGameLogRecorder();
  const held = [...hand];
  const fakeHand = {
    get cards() {
      return held;
    },
    add: (c: CardData) => void held.push(c),
    remove: (c: CardData) => void held.splice(held.indexOf(c), 1),
  } as unknown as Hand;
  const battlefield: Permanent[] = [];
  const drawn: number[] = [];
  const zones = {
    turn: 4,
    library,
    hand: fakeHand,
    battlefield,
    draw: () => void drawn.push(1),
    random: () => 0,
    recorder,
    effects: cardEffects,
  };

  resolveEffects({ card: cultivate, effects, zones });

  return { library, hand: held, battlefield, draws: drawn.length, events: recorder.log().events };
}

describe("resolveEffects", () => {
  it("draws the number of cards the effect says", () => {
    expect(run({ effects: [{ type: "draw", count: 3 }] }).draws).toBe(3);
  });

  it("searches the library for lands, putting the first onto the battlefield tapped and the second into the hand", () => {
    const result = run({
      effects: [
        {
          type: "search-library",
          filter: "basic-land",
          put: [{ zone: "battlefield", tapped: true }, { zone: "hand" }],
        },
      ],
      library: [birds, command, forest, plains, swamp],
    });

    expect(result.battlefield).toEqual([{ card: forest, tapped: true, enteredTurn: 4 }]);
    expect(result.hand).toEqual([plains]);
    expect(result.library.map((c) => c.name).sort()).toEqual(["Birds of Paradise", "Command Tower", "Swamp"]);
  });

  it("records the search, what went where, and the shuffle in the Game log", () => {
    const result = run({
      effects: [
        {
          type: "search-library",
          filter: "basic-land",
          put: [{ zone: "battlefield", tapped: false }, { zone: "hand" }],
        },
      ],
      library: [forest, plains, swamp],
    });

    expect(result.events).toMatchObject([
      { type: "search-library", turn: 4, card: "Cultivate", found: ["Forest", "Plains"] },
      {
        type: "put-onto-battlefield",
        turn: 4,
        card: "Forest",
        cardTypes: ["Land"],
        from: "library",
        tapped: false,
      },
      { type: "put-into-hand", turn: 4, card: "Plains", from: "library" },
      { type: "shuffle", turn: 4, library: ["Swamp"] },
    ]);
  });

  it("finds only basic lands when the filter says basic-land, and any land when it says land", () => {
    const search = (filter: "land" | "basic-land") =>
      run({ effects: [{ type: "search-library", filter, put: [{ zone: "hand" }] }], library: [command, forest] }).hand;

    expect(search("basic-land")).toEqual([forest]);
    expect(search("land")).toEqual([command]);
  });

  it("finds fewer cards than it has destinations when the library has too few matches", () => {
    const result = run({
      effects: [{ type: "search-library", filter: "land", put: [{ zone: "hand" }, { zone: "hand" }] }],
      library: [birds, forest],
    });

    expect(result.hand).toEqual([forest]);
  });

  it("never finds an unsupported card, even one that matches the filter", () => {
    const cardEffects = new Map<string, CardEffects>([
      ["Forest", { status: "unsupported", reason: "does not fit the schema", detail: "does something odd" }],
    ]);

    const result = run({
      effects: [{ type: "search-library", filter: "land", put: [{ zone: "hand" }] }],
      library: [forest, plains],
      cardEffects,
    });

    expect(result.hand).toEqual([plains]);
  });

  it("puts a land that enters tapped onto the battlefield tapped, whatever the effect says", () => {
    const result = run({
      effects: [{ type: "search-library", filter: "land", put: [{ zone: "battlefield", tapped: false }] }],
      library: [tapland],
    });

    expect(result.battlefield).toEqual([{ card: tapland, tapped: true, enteredTurn: 4 }]);
  });

  it("resolves the effects of a card that enters the battlefield", () => {
    const cardEffects = new Map([["Command Tower", supported([{ type: "draw", count: 1 }])]]);

    const result = run({
      effects: [{ type: "search-library", filter: "land", put: [{ zone: "battlefield", tapped: false }] }],
      library: [command],
      cardEffects,
    });

    expect(result.draws).toBe(1);
  });

  it("puts up to the stated number of matching cards from the hand onto the battlefield, in hand order", () => {
    const result = run({
      effects: [{ type: "put-onto-battlefield", from: "hand", filter: "land", count: 2, tapped: false }],
      hand: [birds, forest, plains, swamp],
    });

    expect(result.battlefield.map((p) => p.card.name)).toEqual(["Forest", "Plains"]);
    expect(result.hand).toEqual([birds, swamp]);
  });

  it("puts a card from the hand onto the battlefield tapped when the effect says so, and records it", () => {
    const result = run({
      effects: [{ type: "put-onto-battlefield", from: "hand", filter: "land", count: 1, tapped: true }],
      hand: [forest],
    });

    expect(result.battlefield).toEqual([{ card: forest, tapped: true, enteredTurn: 4 }]);
    expect(result.events).toMatchObject([
      { type: "put-onto-battlefield", turn: 4, card: "Forest", cardTypes: ["Land"], from: "hand", tapped: true },
    ]);
  });

  it("does nothing when no card in the hand matches", () => {
    const result = run({
      effects: [{ type: "put-onto-battlefield", from: "hand", filter: "land", count: 1, tapped: false }],
      hand: [birds],
    });

    expect(result.battlefield).toEqual([]);
    expect(result.hand).toEqual([birds]);
  });

  it("carries out several effects in order", () => {
    const result = run({
      effects: [
        { type: "draw", count: 1 },
        { type: "put-onto-battlefield", from: "hand", filter: "land", count: 1, tapped: false },
      ],
      hand: [forest],
    });

    expect(result.draws).toBe(1);
    expect(result.battlefield).toHaveLength(1);
  });
});

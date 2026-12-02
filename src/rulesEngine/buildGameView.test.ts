import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import buildGameView from "./buildGameView.js";
import CastingError from "./CastingError.js";
import type { CastingCost } from "./castingCost.js";
import CommandZone from "./CommandZone.js";
import type Permanent from "./Permanent.js";

function card(name: string, typeLine: string): CardData {
  return { name, layout: "normal", manaCost: "", typeLine, oracleText: "", colorIdentity: [], faces: [] };
}

const forest = card("Forest", "Basic Land — Forest");
const signet = card("Arcane Signet", "Artifact");
const birds = card("Birds of Paradise", "Creature — Bird");
const atraxa = card("Atraxa, Praetors' Voice", "Legendary Creature — Phyrexian Angel");

const permanents: Permanent[] = [
  { card: forest, tapped: true, enteredTurn: 1 },
  { card: birds, tapped: false, enteredTurn: 3 },
];

const request = {
  turn: 3,
  horizon: 10,
  hand: [signet],
  battlefield: permanents,
  commandZone: new CommandZone([atraxa]),
  librarySize: 90,
  mulligansTaken: 1,
  landPlayed: true,
  castingCost: () => ({ payments: [{}, {}] }) as unknown as CastingCost,
  isSick: (permanent: Permanent) => permanent.enteredTurn === 3,
};

describe("buildGameView", () => {
  it("shows the turn, the hand, the library size, the mulligans and whether the land drop is used", () => {
    const view = buildGameView(request);

    expect(view).toMatchObject({
      turn: 3,
      horizon: 10,
      hand: [signet],
      librarySize: 90,
      mulligansTaken: 1,
      landPlayed: true,
    });
  });

  it("shows each permanent with whether it is tapped and whether it is summoning sick", () => {
    const view = buildGameView(request);

    expect(view.battlefield).toEqual([
      { card: forest, tapped: true, summoningSick: false },
      { card: birds, tapped: false, summoningSick: true },
    ]);
  });

  it("shows each commander in the command zone with the tax its next cast adds", () => {
    const commandZone = new CommandZone([atraxa]);
    commandZone.cast(atraxa);
    commandZone.return(atraxa);

    expect(buildGameView({ ...request, commandZone }).commandZone).toEqual([{ card: atraxa, tax: 2 }]);
  });

  it("lists what can be cast, hand first and then the command zone, leaving out what cannot", () => {
    const castingCost = (name: string) => {
      if (name === "Arcane Signet") throw new CastingError("cannot pay {2}");
      return { payments: [{}, {}, {}] } as unknown as CastingCost;
    };

    const view = buildGameView({ ...request, hand: [signet, birds], castingCost });

    expect(view.castable).toEqual([
      { card: birds, manaToPay: 3 },
      { card: atraxa, manaToPay: 3 },
    ]);
  });

  it("gives the agent a copy of the hand, so changing it does not change the Game", () => {
    const hand = [signet];

    const view = buildGameView({ ...request, hand });
    (view.hand as CardData[]).push(birds);

    expect(hand).toEqual([signet]);
  });
});

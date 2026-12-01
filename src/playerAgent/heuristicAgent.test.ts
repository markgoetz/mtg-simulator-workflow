import { describe, expect, it } from "vitest";
import type { CardData } from "../cardData/index.js";
import type { GameView } from "../gameView/index.js";
import heuristicAgent from "./heuristicAgent.js";

function card(name: string, typeLine: string, manaCost = ""): CardData {
  return { name, layout: "normal", manaCost, typeLine, oracleText: "", colorIdentity: [], faces: [] };
}

const forest = card("Forest", "Basic Land — Forest");
const island = card("Island", "Basic Land — Island");
const solRing = card("Sol Ring", "Artifact", "{1}");
const cultivate = card("Cultivate", "Sorcery", "{2}{G}");
const signet = card("Arcane Signet", "Artifact", "{2}");
const marwyn = card("Marwyn, the Nurturer", "Legendary Creature — Elf Druid", "{2}{G}");

function view(overrides: Partial<GameView> = {}): GameView {
  return {
    turn: 1,
    horizon: 6,
    hand: [],
    battlefield: [],
    commandZone: [{ card: marwyn, tax: 0 }],
    castable: [],
    librarySize: 90,
    mulligansTaken: 0,
    landPlayed: false,
    ...overrides,
  };
}

const hand = (lands: number, nonlands: number) => [
  ...Array<CardData>(lands).fill(forest),
  ...Array<CardData>(nonlands).fill(solRing),
];

describe("heuristicAgent", () => {
  const agent = heuristicAgent();

  describe("chooseMulligan", () => {
    it.each([
      [0, "mulligan"],
      [1, "mulligan"],
      [2, "keep"],
      [5, "keep"],
      [6, "mulligan"],
      [7, "mulligan"],
    ])("with %i lands in seven cards: %s", (lands, decision) => {
      expect(agent.chooseMulligan(view({ hand: hand(lands, 7 - lands) }))).toBe(decision);
    });

    it("keeps any hand after two mulligans", () => {
      expect(agent.chooseMulligan(view({ hand: hand(0, 7), mulligansTaken: 1 }))).toBe("mulligan");
      expect(agent.chooseMulligan(view({ hand: hand(0, 7), mulligansTaken: 2 }))).toBe("keep");
    });
  });

  describe("chooseBottom", () => {
    it("bottoms lands while the hand holds more than three", () => {
      const cards = [forest, island, forest, island, forest, solRing, cultivate];
      expect(agent.chooseBottom(view({ hand: cards }), 2)).toEqual([forest, island]);
    });

    it("then bottoms the most expensive nonland, the last one on a tie", () => {
      const cards = [forest, forest, forest, cultivate, solRing, signet, island];
      expect(agent.chooseBottom(view({ hand: cards }), 2)).toEqual([island, cultivate]);
      const kodamasReach = card("Kodama's Reach", "Sorcery — Arcane", "{2}{G}");
      const tied = [forest, forest, cultivate, signet, kodamasReach, solRing];
      expect(agent.chooseBottom(view({ hand: tied }), 1)).toEqual([kodamasReach]);
    });

    it("counts a hybrid symbol such as {2/W} at its largest part when ranking cost", () => {
      const procession = card("Spectral Procession", "Sorcery", "{2/W}{2/W}{2/W}");
      const vegetation = card("Explosive Vegetation", "Sorcery", "{3}{G}");
      // Mana value 6 against 4; counting {2/W} as 1 would make it 3 and bottom Explosive Vegetation instead.
      expect(agent.chooseBottom(view({ hand: [forest, forest, procession, vegetation] }), 1)).toEqual([procession]);
    });

    it("bottoms lands when only lands are left", () => {
      expect(agent.chooseBottom(view({ hand: [forest, island] }), 1)).toEqual([island]);
    });
  });

  describe("chooseAction", () => {
    it("plays the first land in hand before casting anything", () => {
      const action = agent.chooseAction(
        view({ hand: [solRing, island, forest], castable: [{ card: solRing, manaToPay: 1 }] }),
      );
      expect(action).toEqual({ type: "play-land", card: "Island" });
    });

    it("casts the commander first once the land drop is used", () => {
      const castable = [
        { card: cultivate, manaToPay: 3 },
        { card: marwyn, manaToPay: 3 },
      ];
      expect(agent.chooseAction(view({ landPlayed: true, castable }))).toEqual({
        type: "cast",
        card: "Marwyn, the Nurturer",
      });
    });

    it("otherwise casts the castable card that takes the most mana, the first one on a tie", () => {
      const castable = [
        { card: solRing, manaToPay: 1 },
        { card: signet, manaToPay: 2 },
        { card: card("Mind Stone", "Artifact", "{2}"), manaToPay: 2 },
      ];
      expect(agent.chooseAction(view({ landPlayed: true, castable }))).toEqual({ type: "cast", card: "Arcane Signet" });
    });

    it("casts when it has no land to play", () => {
      expect(agent.chooseAction(view({ hand: [solRing], castable: [{ card: solRing, manaToPay: 1 }] }))).toEqual({
        type: "cast",
        card: "Sol Ring",
      });
    });

    it("passes when nothing is castable", () => {
      expect(agent.chooseAction(view({ hand: [forest], landPlayed: true }))).toEqual({ type: "pass" });
    });
  });
});

import type { CardType } from "../cardData/index.js";

/** An event before the recorder gives it a sequence number. */
export type GameLogEventBody =
  | { type: "setup"; turn: number; commanders: string[]; seed: number; gameNumber: number; horizon: number }
  // Recorded at setup for each card the rules engine must not play, with why (an Unsupported card).
  | { type: "unsupported-card"; turn: number; card: string; reason: string; detail: string }
  // Recorded at setup for each Opponent-facing card: the parts that do nothing in a goldfish.
  | { type: "opponent-facing-card"; turn: number; card: string; parts: string[] }
  // Recorded at setup for each card with Ignored parts: the parts the effect schema cannot express, left out.
  | { type: "ignored-parts-card"; turn: number; card: string; parts: string[] }
  | { type: "shuffle"; turn: number; library: string[] }
  | { type: "draw"; turn: number; card: string }
  | { type: "keep"; turn: number; mulligansTaken: number }
  | { type: "mulligan"; turn: number; mulligansTaken: number }
  | { type: "bottom"; turn: number; cards: string[] }
  | { type: "turn-start"; turn: number }
  // Player agent decisions
  | { type: "decision"; turn: number; action: { type: string; card?: string } }
  | { type: "pass"; turn: number }
  // Rules engine events
  | { type: "play-land"; turn: number; card: string; tapped: boolean }
  // source is the permanent tapped for the mana: a land, or a permanent with a mana ability
  | { type: "mana-spent"; turn: number; source: string; mana: string }
  | ({
      type: "cast";
      turn: number;
      card: string;
      manaCost: string;
      // The mana value of manaCost: commander tax is not part of it
      manaValue: number;
      // The front face's card types, such as ["Artifact", "Creature"], without supertypes or subtypes
      cardTypes: CardType[];
      destination: "battlefield" | "graveyard";
    } & (
      | { from: "hand" }
      // commanderTax is the generic mana paid on top of manaCost
      | { from: "command-zone"; commanderTax: number }
    ))
  // Card effects: card is the card whose effect searched
  | { type: "search-library"; turn: number; card: string; found: string[] }
  // cardTypes are the front face's card types, as on a cast event
  | {
      type: "put-onto-battlefield";
      turn: number;
      card: string;
      cardTypes: CardType[];
      from: "library" | "hand";
      tapped: boolean;
    }
  | { type: "put-into-hand"; turn: number; card: string; from: "library" }
  | { type: "attack"; turn: number; card: string }
  | { type: "activate"; turn: number; card: string }
  | { type: "illegal-action"; turn: number; action: string; card: string; reason: string }
  | { type: "turn-end"; turn: number };

type GameLogEvent = GameLogEventBody & { seq: number };

export default GameLogEvent;

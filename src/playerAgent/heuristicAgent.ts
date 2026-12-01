import type { CardData } from "../cardData/index.js";
import type { GameView } from "../gameView/index.js";
import type Action from "./Action.js";
import isLand from "./isLand.js";
import type PlayerAgent from "./PlayerAgent.js";

/** An opening hand with this many lands or more is kept... */
export const MIN_KEEP_LANDS = 2;
/** ...and with this many or fewer. */
export const MAX_KEEP_LANDS = 5;
/** After this many mulligans any hand is kept. */
export const MAX_MULLIGANS = 2;
/** When bottoming, lands go first while the hand holds more than this many. */
const BOTTOM_LANDS_ABOVE = 3;

/**
 * The mana value of a card's front-face cost, used only to rank cards to bottom: X counts as 0, a number as itself,
 * a hybrid symbol as its largest part ({2/W} is 2) and any other symbol as 1.
 */
function printedManaValue(card: CardData): number {
  const cost = card.faces[0]?.manaCost ?? card.manaCost;
  return [...cost.matchAll(/\{([^}]*)\}/g)].reduce((sum, [, symbol]) => {
    if (symbol === "X") return sum;
    const numbers = symbol!
      .split("/")
      .filter((part) => /^\d+$/.test(part))
      .map(Number);
    return sum + (numbers.length > 0 ? Math.max(...numbers) : 1);
  }, 0);
}

function chooseMulligan(view: GameView): "keep" | "mulligan" {
  if (view.mulligansTaken >= MAX_MULLIGANS) return "keep";
  const lands = view.hand.filter(isLand).length;
  return lands >= MIN_KEEP_LANDS && lands <= MAX_KEEP_LANDS ? "keep" : "mulligan";
}

/** Bottoms a land while the hand holds too many, otherwise the most expensive nonland (the last one on a tie). */
function chooseBottom(view: GameView, count: number): CardData[] {
  const hand = [...view.hand];
  const bottomed: CardData[] = [];
  for (let i = 0; i < count; i++) {
    const lands = hand.filter(isLand);
    const nonlands = hand.filter((card) => !isLand(card));
    const pick =
      lands.length > BOTTOM_LANDS_ABOVE || nonlands.length === 0
        ? lands.at(-1)!
        : nonlands.reduce((most, card) => (printedManaValue(card) >= printedManaValue(most) ? card : most));
    hand.splice(hand.lastIndexOf(pick), 1);
    bottomed.push(pick);
  }
  return bottomed;
}

/** Plays a land, then casts the commander if it can, then the costliest castable card (first on a tie), then passes. */
function chooseAction(view: GameView): Action {
  const land = view.landPlayed ? undefined : view.hand.find(isLand);
  if (land) return { type: "play-land", card: land.name };
  const commanders = new Set(view.commandZone.map((c) => c.card.name));
  const commander = view.castable.find((c) => commanders.has(c.card.name));
  if (commander) return { type: "cast", card: commander.card.name };
  const [first, ...rest] = view.castable;
  if (!first) return { type: "pass" };
  const best = rest.reduce((most, c) => (c.manaToPay > most.manaToPay ? c : most), first);
  return { type: "cast", card: best.card.name };
}

/**
 * A baseline Player agent: keeps a hand by its land count, plays a land each turn and casts what it can afford,
 * the commander first. It never attacks or activates abilities.
 */
export default function heuristicAgent(): PlayerAgent {
  return { chooseMulligan, chooseBottom, chooseAction };
}

import type { CardData } from "../cardData/index.js";
import type { CardFilter, Effect } from "../effectSchema/index.js";
import type { GameLogRecorder } from "../gameLog/index.js";
import type Hand from "./Hand.js";
import hasType from "./hasType.js";
import type Permanent from "./Permanent.js";
import shuffle from "./shuffle.js";

/** The parts of a Game that card effects change. The arrays are the Game's own and are changed in place. */
export interface EffectZones {
  turn: number;
  library: CardData[];
  hand: Hand;
  battlefield: Permanent[];
  draw: () => void;
  random: () => number;
  recorder: GameLogRecorder;
  /** Whether the card enters the battlefield tapped by itself, whatever put it there. */
  entersTapped: (card: CardData) => boolean;
}

interface ResolveRequest {
  /** The card whose effects these are. */
  card: CardData;
  effects: readonly Effect[];
  zones: EffectZones;
}

type Resolver<T extends Effect["type"]> = (args: {
  card: CardData;
  effect: Extract<Effect, { type: T }>;
  zones: EffectZones;
}) => void;

function matches(card: CardData, filter: CardFilter): boolean {
  return hasType(card, "Land") && (filter === "land" || hasType(card, "Basic"));
}

function enter({
  card,
  from,
  tapped,
  zones,
}: {
  card: CardData;
  from: "library" | "hand";
  tapped: boolean;
  zones: EffectZones;
}) {
  const isTapped = tapped || zones.entersTapped(card);
  zones.battlefield.push({ card, tapped: isTapped, enteredTurn: zones.turn });
  zones.recorder.record({ type: "put-onto-battlefield", turn: zones.turn, card: card.name, from, tapped: isTapped });
}

const draw: Resolver<"draw"> = ({ effect, zones }) => {
  for (let i = 0; i < effect.count; i++) zones.draw();
};

/** Finds up to one matching card per destination, in library order, puts each where it goes, then shuffles. */
const searchLibrary: Resolver<"search-library"> = ({ card, effect, zones }) => {
  const { library, hand, recorder, turn } = zones;
  const found = library.filter((c) => matches(c, effect.filter)).slice(0, effect.put.length);
  for (const c of found) library.splice(library.indexOf(c), 1);
  recorder.record({ type: "search-library", turn, card: card.name, found: found.map((c) => c.name) });
  found.forEach((c, i) => {
    const destination = effect.put[i]!;
    if (destination.zone === "battlefield")
      return enter({ card: c, from: "library", tapped: destination.tapped, zones });
    hand.add(c);
    recorder.record({ type: "put-into-hand", turn, card: c.name, from: "library" });
  });
  library.splice(0, library.length, ...shuffle(library, zones.random));
  recorder.record({ type: "shuffle", turn, library: library.map((c) => c.name) });
};

/** Puts up to `count` matching cards from the hand onto the battlefield, in hand order. */
const putOntoBattlefield: Resolver<"put-onto-battlefield"> = ({ effect, zones }) => {
  const chosen = zones.hand.cards.filter((c) => matches(c, effect.filter)).slice(0, effect.count);
  for (const c of chosen) {
    zones.hand.remove(c);
    enter({ card: c, from: "hand", tapped: effect.tapped, zones });
  }
};

const resolvers: { [T in Effect["type"]]: Resolver<T> } = {
  draw,
  "search-library": searchLibrary,
  "put-onto-battlefield": putOntoBattlefield,
};

/** Carries out a card's effects in order, recording what each one did in the Game log. */
export default function resolveEffects({ card, effects, zones }: ResolveRequest): void {
  for (const effect of effects) (resolvers[effect.type] as Resolver<typeof effect.type>)({ card, effect, zones });
}

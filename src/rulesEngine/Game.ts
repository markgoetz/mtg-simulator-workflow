import type { CardData } from "../cardData/index.js";
import type { GameLogRecorder } from "../gameLog/index.js";
import type { GameView } from "../gameView/index.js";
import CommandZone from "./CommandZone.js";
import createRandom from "./createRandom.js";
import entersTapped from "./entersTapped.js";
import Hand from "./Hand.js";
import hasType from "./hasType.js";
import type OpeningHandChooser from "./OpeningHandChooser.js";
import parseManaCost from "./parseManaCost.js";
import payWithLands from "./payWithLands.js";
import type Permanent from "./Permanent.js";
import shuffle from "./shuffle.js";

const PERMANENT_TYPES = ["Creature", "Artifact", "Enchantment", "Planeswalker", "Battle"];
const isCreature = (card: CardData) => hasType(card, "Creature");

export interface GameOptions {
  commanders: CardData[];
  /** The cards to shuffle into the library, commanders excluded. */
  library: CardData[];
  seed: number;
  horizon: number;
  recorder: GameLogRecorder;
}

type ActionType = "play-land" | "cast" | "attack" | "activate";

interface PermanentQuery {
  action: ActionType;
  name: string;
  allowed: (card: CardData) => boolean;
  /** How to describe an allowed permanent in a rejection, such as "a creature". */
  required: string;
}

/** One goldfish Game: the zones and turn structure. It decides what is allowed, not what to do. */
export default class Game {
  private turn = 0;
  private readonly library: CardData[];
  private readonly hand: Hand;
  private readonly commandZone: CommandZone;
  private battlefield: Permanent[] = [];
  private landPlayed = false;
  private readonly commanderColours: string[];

  constructor(private readonly options: GameOptions) {
    const random = createRandom(options.seed);
    this.library = shuffle(options.library, random);
    this.commanderColours = [...new Set(options.commanders.flatMap((c) => c.colorIdentity))];
    this.commandZone = new CommandZone(options.commanders);
    this.hand = new Hand({
      library: this.library,
      random,
      recorder: options.recorder,
      draw: () => this.draw(),
      view: () => this.view(),
    });
  }

  /** Shuffles the library and settles the opening hand with the chooser. The player is on the draw. */
  start(chooser: OpeningHandChooser): void {
    const { commanders, seed, recorder } = this.options;
    recorder.record({ type: "setup", turn: 0, commanders: commanders.map((c) => c.name), seed });
    recorder.record({ type: "shuffle", turn: 0, library: this.library.map((c) => c.name) });
    this.hand.chooseOpening(chooser);
  }

  isOver(): boolean {
    return this.turn >= this.options.horizon;
  }

  /** Untaps everything, resets the land drop and draws. */
  startTurn(): void {
    this.turn += 1;
    this.landPlayed = false;
    for (const permanent of this.battlefield) permanent.tapped = false;
    this.options.recorder.record({ type: "turn-start", turn: this.turn });
    this.draw();
  }

  endTurn(): void {
    this.options.recorder.record({ type: "turn-end", turn: this.turn });
  }

  /** Records the Player agent's decision to do nothing more this turn. */
  pass(): void {
    this.options.recorder.record({ type: "pass", turn: this.turn });
  }

  /** Plays a land from hand: one a turn, tapped if it says so. */
  playLand(name: string): void {
    const reject = (reason: string) => this.reject({ action: "play-land", card: name, reason });
    const card = this.cardInHand(name);
    if (typeof card === "string") return reject(card);
    if (!hasType(card, "Land")) return reject(`${name} is not a land`);
    if (this.landPlayed) return reject("a land was already played this turn");
    this.landPlayed = true;
    this.hand.remove(card);
    const tapped = entersTapped(card);
    this.battlefield.push({ card, tapped, enteredTurn: this.turn });
    this.options.recorder.record({ type: "play-land", turn: this.turn, card: name, tapped });
  }

  /**
   * Casts a card from hand, or a commander from the command zone, by tapping untapped lands for its mana cost.
   * A commander costs {2} more for each previous cast (commander tax). Card effects are not resolved yet.
   */
  cast(name: string): void {
    const reject = (reason: string) => this.reject({ action: "cast", card: name, reason });
    const fromHand = this.hand.cards.find((c) => c.name === name);
    const card = fromHand ?? this.commandZone.find(name);
    if (!card) return reject(`${name} is not in hand or the command zone`);
    if (hasType(card, "Land")) return reject(`${name} is a land, so it is played rather than cast`);
    const manaCost = card.faces[0]?.manaCost ?? card.manaCost;
    if (manaCost === "") return reject(`${name} has no mana cost`);
    const tax = fromHand ? 0 : this.commandZone.tax(card);
    const cost = parseManaCost({ manaCost, cardName: name });
    cost.generic += tax;
    const payments = payWithLands({ cost, battlefield: this.battlefield, commanderColours: this.commanderColours });
    const taxText = tax > 0 ? ` plus {${tax}} commander tax` : "";
    if (!payments) return reject(`cannot pay ${manaCost}${taxText}`);

    const { recorder } = this.options;
    for (const { source, mana } of payments) {
      source.tapped = true;
      recorder.record({ type: "mana-spent", turn: this.turn, land: source.card.name, mana });
    }
    if (fromHand) this.hand.remove(card);
    else this.commandZone.cast(card);
    const isPermanent = PERMANENT_TYPES.some((type) => hasType(card, type));
    if (isPermanent) this.battlefield.push({ card, tapped: false, enteredTurn: this.turn });
    const destination = isPermanent ? "battlefield" : "graveyard";
    const from = fromHand ? { from: "hand" as const } : { from: "command-zone" as const, commanderTax: tax };
    recorder.record({ type: "cast", turn: this.turn, card: name, manaCost, destination, ...from });
  }

  /** Attacks with a creature, tapping it. A creature that entered this turn cannot. */
  attack(name: string): void {
    const permanent = this.untappedPermanent({ action: "attack", name, allowed: isCreature, required: "a creature" });
    if (!permanent) return;
    permanent.tapped = true;
    this.options.recorder.record({ type: "attack", turn: this.turn, card: name });
  }

  /** Uses a permanent's tap ability, tapping it; the ability has no effect yet. A creature that entered this turn cannot. */
  activate(name: string): void {
    const permanent = this.untappedPermanent({ action: "activate", name, allowed: () => true, required: "" });
    if (!permanent) return;
    permanent.tapped = true;
    this.options.recorder.record({ type: "activate", turn: this.turn, card: name });
  }

  view(): GameView {
    return {
      turn: this.turn,
      horizon: this.options.horizon,
      hand: [...this.hand.cards],
      battlefield: this.battlefield.map((p) => ({ card: p.card, tapped: p.tapped, summoningSick: this.isSick(p) })),
      commandZone: this.commandZone.cards.map((card) => ({ card, tax: this.commandZone.tax(card) })),
      librarySize: this.library.length,
      mulligansTaken: this.hand.mulligansTaken,
      landPlayed: this.landPlayed,
    };
  }

  private isSick(permanent: Permanent): boolean {
    return permanent.enteredTurn === this.turn && isCreature(permanent.card);
  }

  /** Finds a permanent that may tap now, or records why none can. */
  private untappedPermanent({ action, name, allowed, required }: PermanentQuery): Permanent | undefined {
    const reject = (reason: string) => void this.reject({ action, card: name, reason });
    const named = this.battlefield.filter((p) => p.card.name === name);
    if (named.length === 0) return reject(`${name} is not on the battlefield`);
    if (!named.every((p) => allowed(p.card))) return reject(`${name} is not ${required}`);
    const ready = named.find((p) => !p.tapped && !this.isSick(p));
    if (ready) return ready;
    const reason = named.some((p) => !p.tapped) ? `${name} has summoning sickness` : `${name} is tapped`;
    return reject(reason);
  }

  private cardInHand(name: string): CardData | string {
    return this.hand.cards.find((card) => card.name === name) ?? `${name} is not in hand`;
  }

  private reject({ action, card, reason }: { action: ActionType; card: string; reason: string }): void {
    this.options.recorder.record({ type: "illegal-action", turn: this.turn, action, card, reason });
  }

  private draw(): void {
    const card = this.library.shift();
    if (!card) throw new Error(`Cannot draw on turn ${this.turn}: the library is empty`);
    this.hand.add(card);
    this.options.recorder.record({ type: "draw", turn: this.turn, card: card.name });
  }
}

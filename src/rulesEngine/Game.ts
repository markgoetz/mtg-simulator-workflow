import type { CardData } from "../cardData/index.js";
import type { GameLogRecorder } from "../gameLog/index.js";
import type { GameView } from "../gameView/index.js";
import castingCost, { type CastingCost } from "./castingCost.js";
import CastingError from "./CastingError.js";
import CommandZone from "./CommandZone.js";
import createRandom from "./createRandom.js";
import entersTapped from "./entersTapped.js";
import Hand from "./Hand.js";
import hasType from "./hasType.js";
import type OpeningHandChooser from "./OpeningHandChooser.js";
import type Permanent from "./Permanent.js";
import shuffle from "./shuffle.js";

const PERMANENT_TYPES = ["Creature", "Artifact", "Enchantment", "Planeswalker", "Battle"];

export interface GameOptions {
  commanders: CardData[];
  /** The cards to shuffle into the library, commanders excluded. */
  library: CardData[];
  seed: number;
  horizon: number;
  recorder: GameLogRecorder;
}

type ActionType = "play-land" | "cast" | "attack" | "activate";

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
    const card = this.cardInHand(name);
    if (typeof card === "string") return this.reject("play-land", name, card);
    if (!hasType(card, "Land")) return this.reject("play-land", name, `${name} is not a land`);
    if (this.landPlayed) return this.reject("play-land", name, "a land was already played this turn");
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
    let casting: CastingCost;
    try {
      casting = this.castingCost(name);
    } catch (error) {
      if (error instanceof CastingError) return this.reject("cast", name, error.message);
      throw error;
    }
    const { card, fromHand, manaCost, tax, payments } = casting;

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
    const permanent = this.untappedPermanent("attack", name, (card) => hasType(card, "Creature"), "a creature");
    if (!permanent) return;
    permanent.tapped = true;
    this.options.recorder.record({ type: "attack", turn: this.turn, card: name });
  }

  /** Uses a permanent's tap ability, tapping it; the ability has no effect yet. A creature that entered this turn cannot. */
  activate(name: string): void {
    const permanent = this.untappedPermanent("activate", name, () => true, "");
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
      castable: [...this.hand.cards, ...this.commandZone.cards].flatMap((card) => {
        try {
          return [{ card, manaValue: this.castingCost(card.name).payments.length }];
        } catch (error) {
          if (error instanceof CastingError) return [];
          throw error;
        }
      }),
      librarySize: this.library.length,
      mulligansTaken: this.hand.mulligansTaken,
      landPlayed: this.landPlayed,
    };
  }

  private castingCost(name: string): CastingCost {
    const { hand, commandZone, battlefield, commanderColours } = this;
    return castingCost(name, { hand: hand.cards, commandZone, battlefield, commanderColours });
  }

  private isSick(permanent: Permanent): boolean {
    return permanent.enteredTurn === this.turn && hasType(permanent.card, "Creature");
  }

  /** Finds a permanent that may tap now, or records why none can. */
  private untappedPermanent(
    action: ActionType,
    name: string,
    allowed: (card: CardData) => boolean,
    required: string,
  ): Permanent | undefined {
    const named = this.battlefield.filter((p) => p.card.name === name);
    if (named.length === 0) return void this.reject(action, name, `${name} is not on the battlefield`);
    if (!named.every((p) => allowed(p.card))) return void this.reject(action, name, `${name} is not ${required}`);
    const ready = named.find((p) => !p.tapped && !this.isSick(p));
    if (ready) return ready;
    const reason = named.some((p) => !p.tapped) ? `${name} has summoning sickness` : `${name} is tapped`;
    return void this.reject(action, name, reason);
  }

  private cardInHand(name: string): CardData | string {
    return this.hand.cards.find((card) => card.name === name) ?? `${name} is not in hand`;
  }

  private reject(action: ActionType, card: string, reason: string): void {
    this.options.recorder.record({ type: "illegal-action", turn: this.turn, action, card, reason });
  }

  private draw(): void {
    const card = this.library.shift();
    if (!card) throw new Error(`Cannot draw on turn ${this.turn}: the library is empty`);
    this.hand.add(card);
    this.options.recorder.record({ type: "draw", turn: this.turn, card: card.name });
  }
}

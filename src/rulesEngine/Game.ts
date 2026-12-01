import type { CardData } from "../cardData/index.js";
import type { GameView } from "../gameView/index.js";
import castableCards from "./castableCards.js";
import castingCost, { type CastingCost } from "./castingCost.js";
import CastingError from "./CastingError.js";
import CommandZone from "./CommandZone.js";
import createRandom from "./createRandom.js";
import entersTapped from "./entersTapped.js";
import findTappablePermanent, { type TappableQuery } from "./findTappablePermanent.js";
import type GameOptions from "./GameOptions.js";
import Hand from "./Hand.js";
import hasType, { isCreature, isPermanent } from "./hasType.js";
import type OpeningHandChooser from "./OpeningHandChooser.js";
import type Permanent from "./Permanent.js";
import recordCardEffects from "./recordCardEffects.js";
import resolveEffects, { type EffectZones } from "./resolveEffects.js";
import shuffle from "./shuffle.js";

type ActionType = "play-land" | "cast" | "attack" | "activate";

interface PermanentQuery extends Pick<TappableQuery, "name" | "allowed" | "required"> {
  action: ActionType;
}

/** One goldfish Game: the zones and turn structure. It decides what is allowed, not what to do. */
export default class Game {
  private turn = 0;
  private readonly random: () => number;
  private readonly library: CardData[];
  private readonly hand: Hand;
  private readonly commandZone: CommandZone;
  private battlefield: Permanent[] = [];
  private landPlayed = false;
  private readonly commanderColours: string[];

  constructor(private readonly options: GameOptions) {
    this.random = createRandom(options.seed);
    this.library = shuffle(options.library, this.random);
    this.commanderColours = [...new Set(options.commanders.flatMap((c) => c.colorIdentity))];
    this.commandZone = new CommandZone(options.commanders);
    this.hand = new Hand({
      library: this.library,
      random: this.random,
      recorder: options.recorder,
      draw: () => this.draw(),
      view: () => this.view(),
    });
  }

  /** Notes unsupported and opponent-facing cards, shuffles and settles the opening hand. The player is on the draw. */
  start(chooser: OpeningHandChooser): void {
    const { commanders, seed, gameNumber, horizon, recorder } = this.options;
    recorder.record({ type: "setup", turn: 0, commanders: commanders.map((c) => c.name), seed, gameNumber, horizon });
    recordCardEffects(this.options.effects, recorder);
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

  /** Plays a land from hand: one a turn, tapped if it says so. An unsupported land is not played. */
  playLand(name: string): void {
    const reject = (reason: string) => this.reject({ action: "play-land", card: name, reason });
    const card = this.cardInHand(name);
    if (typeof card === "string") return reject(card);
    if (!hasType(card, "Land")) return reject(`${name} is not a land`);
    const effects = this.options.effects.get(name);
    if (effects?.status === "unsupported") return reject(`${name} is an unsupported card: ${effects.reason}`);
    if (this.landPlayed) return reject("a land was already played this turn");
    this.landPlayed = true;
    this.hand.remove(card);
    const tapped = entersTapped(card, effects);
    this.battlefield.push({ card, tapped, enteredTurn: this.turn });
    this.options.recorder.record({ type: "play-land", turn: this.turn, card: name, tapped });
  }

  /**
   * Casts a card from hand, or a commander from the command zone, by tapping untapped permanents for its mana
   * cost, then carries out its effects. A commander costs {2} more for each previous cast (commander tax).
   */
  cast(name: string): void {
    let casting: CastingCost;
    try {
      casting = this.castingCost(name);
    } catch (error) {
      if (error instanceof CastingError) return this.reject({ action: "cast", card: name, reason: error.message });
      throw error;
    }
    const { card, fromHand, manaCost, tax, payments } = casting;

    const { recorder, effects } = this.options;
    for (const { source, mana } of payments) {
      source.tapped = true;
      recorder.record({ type: "mana-spent", turn: this.turn, source: source.card.name, mana });
    }
    if (fromHand) this.hand.remove(card);
    else this.commandZone.cast(card);
    const effect = effects.get(name);
    const destination = isPermanent(card) ? "battlefield" : "graveyard";
    if (isPermanent(card)) this.battlefield.push({ card, tapped: entersTapped(card, effect), enteredTurn: this.turn });
    const from = fromHand ? { from: "hand" as const } : { from: "command-zone" as const, commanderTax: tax };
    recorder.record({ type: "cast", turn: this.turn, card: name, manaCost, destination, ...from });
    if (effect?.status === "supported") {
      resolveEffects({ card, effects: effect.description.onResolve, zones: this.effectZones() });
    }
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
      castable: castableCards({
        cards: [...this.hand.cards, ...this.commandZone.cards],
        castingCost: this.castingCost,
      }),
      librarySize: this.library.length,
      mulligansTaken: this.hand.mulligansTaken,
      landPlayed: this.landPlayed,
    };
  }

  private readonly castingCost = (name: string): CastingCost => {
    const { commandZone, battlefield, commanderColours, isSick } = this;
    const { effects } = this.options;
    return castingCost(name, { hand: this.hand.cards, commandZone, battlefield, commanderColours, effects, isSick });
  };

  private effectZones(): EffectZones {
    const { turn, library, hand, battlefield, random, options } = this;
    const draw = () => this.draw();
    const tapped = (card: CardData) => entersTapped(card, options.effects.get(card.name));
    return { turn, library, hand, battlefield, draw, random, recorder: options.recorder, entersTapped: tapped };
  }

  private readonly isSick = (permanent: Permanent): boolean =>
    permanent.enteredTurn === this.turn && isCreature(permanent.card);

  /** Finds a permanent that may tap now, or records why none can. */
  private untappedPermanent({ action, name, allowed, required }: PermanentQuery): Permanent | undefined {
    const { battlefield, isSick } = this;
    const found = findTappablePermanent({ battlefield, name, allowed, required, isSick });
    if (typeof found !== "string") return found;
    return void this.reject({ action, card: name, reason: found });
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

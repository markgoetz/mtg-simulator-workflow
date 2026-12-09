/** A mana symbol a permanent can add. */
export type ManaSymbol = "W" | "U" | "B" | "R" | "G" | "C";

/**
 * One mana a permanent adds when tapped: a fixed symbol, a choice between symbols (such as `["G", "U"]`),
 * one mana of any color, or one mana of any color in the commanders' color identity.
 */
export type ManaOption = ManaSymbol | ManaSymbol[] | "any-color" | "commander-identity";

/** Which cards an effect may pick: any land, or only basic lands. */
export type CardFilter = "land" | "basic-land";

/** Where one card found by a search goes. */
export type Destination = { zone: "hand" } | { zone: "battlefield"; tapped: boolean };

/** One thing that happens when a card resolves. */
export type Effect =
  | { type: "draw"; count: number }
  /** Search the library for up to one card per destination, put them there in order, then shuffle. */
  | { type: "search-library"; filter: CardFilter; put: Destination[] }
  /** Put up to `count` matching cards from the hand onto the battlefield. */
  | { type: "put-onto-battlefield"; from: "hand"; filter: CardFilter; count: number; tapped: boolean };

/** What a card does, in the effect schema (ADR 0001). The rules engine executes only this. */
export default interface EffectDescription {
  /** What happens when the card resolves: a spell's effect, or what a permanent does as it enters. */
  onResolve: Effect[];
  /** The mana the permanent adds when tapped ("{T}: Add ..."), one entry per mana; empty if none. */
  tapForMana: ManaOption[];
  /** Whether the permanent always enters the battlefield tapped. */
  entersTapped: boolean;
  /** The parts of the card that only matter with opponents present; in a goldfish they do nothing. */
  opponentFacing: string[];
  /**
   * The parts of the card the schema cannot express, left out so they do nothing. Only parts that cannot make the
   * deck look better than it is may be listed here (a land's condition for entering tapped is the one exception).
   */
  ignoredParts: string[];
}

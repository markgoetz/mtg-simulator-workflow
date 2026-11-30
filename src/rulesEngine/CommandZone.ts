import type { CardData } from "../cardData/index.js";

/** The generic mana added to a commander's cost for each time it has been cast before. */
export const COMMANDER_TAX_PER_CAST = 2;

/**
 * The command zone for a whole Game: where the commanders start and can be cast from.
 * It counts each commander's casts, so its commander tax survives a trip to the battlefield and back.
 */
export default class CommandZone {
  private readonly present: CardData[];
  private readonly casts = new Map<CardData, number>();

  constructor(private readonly commanders: readonly CardData[]) {
    this.present = [...commanders];
    for (const commander of commanders) this.casts.set(commander, 0);
  }

  /** The commanders in the command zone now. */
  get cards(): readonly CardData[] {
    return this.present;
  }

  find(name: string): CardData | undefined {
    return this.present.find((card) => card.name === name);
  }

  /** The commander tax: {2} more generic mana for each previous cast of this commander. */
  tax(commander: CardData): number {
    return (this.casts.get(commander) ?? 0) * COMMANDER_TAX_PER_CAST;
  }

  /** Takes a commander out to be cast, counting the cast towards its commander tax. */
  cast(commander: CardData): void {
    const at = this.present.indexOf(commander);
    if (at < 0) throw new Error(`Cannot cast ${commander.name}: it is not in the command zone`);
    this.present.splice(at, 1);
    this.casts.set(commander, (this.casts.get(commander) ?? 0) + 1);
  }

  /** Puts a commander back, as when it would leave the battlefield. Card effects will use this (ADR 0001). */
  return(commander: CardData): void {
    if (!this.commanders.includes(commander)) {
      throw new Error(`Cannot return ${commander.name} to the command zone: it is not a commander`);
    }
    if (!this.present.includes(commander)) this.present.push(commander);
  }
}

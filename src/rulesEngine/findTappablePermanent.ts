import type { CardData } from "../cardData/index.js";
import type Permanent from "./Permanent.js";

export interface TappableQuery {
  battlefield: readonly Permanent[];
  name: string;
  allowed: (card: CardData) => boolean;
  /** How to describe an allowed permanent in a rejection, such as "a creature". */
  required: string;
  isSick: (permanent: Permanent) => boolean;
}

/** Finds a permanent with this name that may tap now, or says why none can. */
export default function findTappablePermanent({
  battlefield,
  name,
  allowed,
  required,
  isSick,
}: TappableQuery): Permanent | string {
  const named = battlefield.filter((p) => p.card.name === name);
  if (named.length === 0) return `${name} is not on the battlefield`;
  if (!named.every((p) => allowed(p.card))) return `${name} is not ${required}`;
  const ready = named.find((p) => !p.tapped && !isSick(p));
  if (ready) return ready;
  return named.some((p) => !p.tapped) ? `${name} has summoning sickness` : `${name} is tapped`;
}

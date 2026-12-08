import type { CardData } from "../cardData/index.js";
import resolveEffects, { type EffectZones } from "./resolveEffects.js";

/** Carries out what a card does as it resolves or enters the battlefield, if its effects are supported. */
export default function resolveOnEnter({ card, zones }: { card: CardData; zones: EffectZones }): void {
  const effect = zones.effects.get(card.name);
  if (effect?.status === "supported") resolveEffects({ card, effects: effect.description.onResolve, zones });
}

import type { CardData } from "../cardData/index.js";
import type { CardEffects } from "../effectSchema/index.js";

/**
 * Whether the card always enters the battlefield tapped: as its effect description says, or, for a card without
 * one, as its oracle text says. A conditional "enters tapped unless ..." enters untapped for now.
 */
export default function entersTapped(card: CardData, effects?: CardEffects): boolean {
  if (effects?.status === "supported") return effects.description.entersTapped;
  const text = card.faces[0]?.oracleText ?? card.oracleText;
  return /\benters (the battlefield )?tapped\.?\s*$/m.test(text);
}

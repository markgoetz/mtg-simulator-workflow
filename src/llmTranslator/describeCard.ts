import type { CardData } from "../cardData/index.js";

/** The card as the model sees it: its name, then each face with its mana cost, type line and oracle text. */
export default function describeCard(card: CardData): string {
  const faces = card.faces.map(
    (face, index) =>
      `Face ${index + 1} of ${card.faces.length}: ${face.name}\n` +
      `Mana cost: ${face.manaCost || "(none)"}\n` +
      `Type line: ${face.typeLine}\n` +
      `Oracle text:\n${face.oracleText || "(none)"}`,
  );
  return [`Card: ${card.name}`, ...faces].join("\n\n");
}

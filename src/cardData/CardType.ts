/** The Magic card types. Supertypes such as Legendary and subtypes such as Elf are not card types. */
export const CARD_TYPES = [
  "Artifact",
  "Battle",
  "Creature",
  "Enchantment",
  "Instant",
  "Kindred",
  "Land",
  "Planeswalker",
  "Sorcery",
] as const;

type CardType = (typeof CARD_TYPES)[number];

export default CardType;

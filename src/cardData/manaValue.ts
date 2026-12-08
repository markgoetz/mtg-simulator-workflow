/**
 * The mana value of a mana cost such as "{2}{G}": X counts as 0, a number as itself, a hybrid symbol as its largest
 * part ({2/W} is 2) and any other symbol as 1.
 */
export default function manaValue(manaCost: string): number {
  return [...manaCost.matchAll(/\{([^}]*)\}/g)].reduce((sum, [, symbol]) => {
    if (symbol === "X") return sum;
    const numbers = symbol!
      .split("/")
      .filter((part) => /^\d+$/.test(part))
      .map(Number);
    return sum + (numbers.length > 0 ? Math.max(...numbers) : 1);
  }, 0);
}

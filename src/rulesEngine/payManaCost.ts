import type { ManaCost } from "./parseManaCost.js";

export interface ManaSource<T> {
  source: T;
  /** The mana it can produce; it produces one mana when tapped. */
  options: string[];
}

export interface ManaPayment<T> {
  source: T;
  mana: string;
}

/**
 * Pays a cost by tapping sources, each giving one mana; a permanent that adds several mana is listed once per mana.
 * Coloured symbols are matched to distinct sources (trying the least flexible sources first), then the remaining
 * sources pay the generic part. Returns undefined when the cost cannot be paid.
 */
export default function payManaCost<T>(cost: ManaCost, sources: ManaSource<T>[]): ManaPayment<T>[] | undefined {
  if (sources.length < cost.coloured.length + cost.generic) return undefined;
  const ordered = [...sources].sort((a, b) => a.options.length - b.options.length);

  const assign = (symbol: number, used: Map<number, string>): Map<number, string> | undefined => {
    if (symbol === cost.coloured.length) return used;
    for (const [index, { options }] of ordered.entries()) {
      if (used.has(index)) continue;
      const mana = cost.coloured[symbol]!.find((colour) => options.includes(colour));
      if (mana === undefined) continue;
      const result = assign(symbol + 1, new Map(used).set(index, mana));
      if (result) return result;
    }
    return undefined;
  };

  const coloured = assign(0, new Map());
  if (!coloured) return undefined;
  const payments: ManaPayment<T>[] = [...coloured].map(([index, mana]) => ({ source: ordered[index]!.source, mana }));
  const generic = payGeneric({ ordered, coloured, generic: cost.generic });
  return generic && [...payments, ...generic];
}

interface GenericRequest<T> {
  ordered: ManaSource<T>[];
  coloured: Map<number, string>;
  generic: number;
}

/**
 * Pays the generic part with the sources left, a whole permanent at a time so its mana is not wasted: first any
 * permanent already tapped for a coloured symbol, then the one adding the most mana that does not overpay, then
 * the one that overpays least. Ties go to the least flexible source.
 */
function payGeneric<T>({ ordered, coloured, generic }: GenericRequest<T>): ManaPayment<T>[] | undefined {
  const tapped = new Set([...coloured.keys()].map((index) => ordered[index]!.source));
  const groups = new Map<T, ManaSource<T>[]>();
  for (const [index, source] of ordered.entries()) {
    if (coloured.has(index) || source.options.length === 0) continue;
    groups.set(source.source, [...(groups.get(source.source) ?? []), source]);
  }
  const payments: ManaPayment<T>[] = [];
  let left = generic;
  while (left > 0) {
    const group = pickGroup({ groups: [...groups.values()], tapped, left });
    if (!group) return undefined;
    groups.delete(group[0]!.source);
    for (const { source, options } of group.slice(0, left)) payments.push({ source, mana: options[0]! });
    left -= Math.min(left, group.length);
  }
  return payments;
}

function pickGroup<T>({ groups, tapped, left }: { groups: ManaSource<T>[][]; tapped: Set<T>; left: number }) {
  const free = groups.find((group) => tapped.has(group[0]!.source));
  if (free) return free;
  let best: ManaSource<T>[] | undefined;
  for (const group of groups) {
    const fits = group.length <= left;
    if (!best) best = group;
    else if (fits && (best.length > left || group.length > best.length)) best = group;
    else if (!fits && best.length > left && group.length < best.length) best = group;
  }
  return best;
}

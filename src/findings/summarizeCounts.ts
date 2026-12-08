/** How a count is spread across Games. Percentiles are nearest-rank, so each is a count some Game had. */
export interface CountSummary {
  min: number;
  p10: number;
  p25: number;
  /** The median. */
  p50: number;
  p75: number;
  p90: number;
  max: number;
  mean: number;
}

/** Summarises a histogram: for each count, the number of Games that had it. */
export default function summarizeCounts(histogram: ReadonlyMap<number, number>): CountSummary {
  const entries = [...histogram].sort(([a], [b]) => a - b);
  const games = entries.reduce((total, [, count]) => total + count, 0);
  if (games === 0) throw new Error("There are no Games to summarise");

  /** The smallest count that at least this percentage of Games did not exceed. */
  const percentile = (percent: number): number => {
    const rank = Math.ceil((percent * games) / 100);
    let seen = 0;
    return entries.find(([, count]) => (seen += count) >= rank)![0];
  };

  return {
    min: entries[0]![0],
    p10: percentile(10),
    p25: percentile(25),
    p50: percentile(50),
    p75: percentile(75),
    p90: percentile(90),
    max: entries.at(-1)![0],
    mean: entries.reduce((sum, [value, count]) => sum + value * count, 0) / games,
  };
}

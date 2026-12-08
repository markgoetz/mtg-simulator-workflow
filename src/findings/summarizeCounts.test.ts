import { describe, expect, it } from "vitest";
import summarizeCounts from "./summarizeCounts.js";

/** A histogram of the given values, one per Game. */
function histogram(values: number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

describe("summarizeCounts", () => {
  it("gives nearest-rank percentiles, the extremes and the mean", () => {
    expect(summarizeCounts(histogram([7, 2, 10, 4, 9, 1, 5, 8, 3, 6]))).toEqual({
      min: 1,
      p10: 1,
      p25: 3,
      p50: 5,
      p75: 8,
      p90: 9,
      max: 10,
      mean: 5.5,
    });
  });

  it("weighs each value by the number of Games that had it, without interpolating", () => {
    // Sorted: 0 0 0 0 0 0 0 4 4 4
    expect(summarizeCounts(histogram([4, 0, 0, 4, 0, 0, 4, 0, 0, 0]))).toEqual({
      min: 0,
      p10: 0,
      p25: 0,
      p50: 0,
      p75: 4,
      p90: 4,
      max: 4,
      mean: 1.2,
    });
  });

  it("gives the one value of a single Game everywhere", () => {
    expect(summarizeCounts(histogram([3]))).toEqual({
      min: 3,
      p10: 3,
      p25: 3,
      p50: 3,
      p75: 3,
      p90: 3,
      max: 3,
      mean: 3,
    });
  });

  it("fails clearly when there are no Games", () => {
    expect(() => summarizeCounts(new Map())).toThrow("There are no Games to summarise");
  });
});

import { describe, expect, it } from "vitest";
import manaValue from "./manaValue.js";

describe("manaValue", () => {
  it.each([
    ["", 0],
    ["{0}", 0],
    ["{2}{G}", 3],
    ["{G}{W}{U}{B}", 4],
    ["{10}", 10],
    ["{C}{C}", 2],
    ["{S}", 1],
    ["{X}{R}", 1],
    ["{G/W}{G/W}", 2],
    ["{2/W}{2/W}", 4],
    ["{G/P}", 1],
  ])("of %j is %i", (manaCost, expected) => {
    expect(manaValue(manaCost)).toBe(expected);
  });
});

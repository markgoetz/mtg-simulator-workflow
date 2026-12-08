import type { SetupEvent } from "./setupOf.js";

/** Checks that a Game log was played to the same Horizon with the same commanders as the first. */
export default function checkComparable({ first, setup }: { first: SetupEvent; setup: SetupEvent }): void {
  if (setup.horizon !== first.horizon)
    throw new Error(
      `Game ${setup.gameNumber} was played to a Horizon of ${setup.horizon}, ` +
        `but Game ${first.gameNumber} to a Horizon of ${first.horizon}`,
    );
  if (setup.commanders.join("\n") !== first.commanders.join("\n"))
    throw new Error(
      `Game ${setup.gameNumber} has the commanders ${setup.commanders.join(", ")}, ` +
        `but Game ${first.gameNumber} has ${first.commanders.join(", ")}`,
    );
}

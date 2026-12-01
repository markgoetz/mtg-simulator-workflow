import hasType from "./hasType.js";
import landMana from "./landMana.js";
import type { ManaCost } from "./parseManaCost.js";
import payManaCost, { type ManaPayment } from "./payManaCost.js";
import type Permanent from "./Permanent.js";

interface LandPaymentRequest {
  cost: ManaCost;
  battlefield: readonly Permanent[];
  commanderColours: readonly string[];
}

/** Chooses untapped lands on the battlefield to pay a cost; undefined if they cannot. Nothing is tapped yet. */
export default function payWithLands({
  cost,
  battlefield,
  commanderColours,
}: LandPaymentRequest): ManaPayment<Permanent>[] | undefined {
  const lands = battlefield
    .filter((p) => !p.tapped && hasType(p.card, "Land"))
    .map((land) => ({ source: land, options: landMana(land.card, commanderColours) }));
  return payManaCost(cost, lands);
}

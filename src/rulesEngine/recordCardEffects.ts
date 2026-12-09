import type { CardEffects } from "../effectSchema/index.js";
import type { GameLogRecorder } from "../gameLog/index.js";

/** Records, before the Game starts, which cards are unsupported and why, and which have opponent-facing or ignored parts. */
export default function recordCardEffects(effects: ReadonlyMap<string, CardEffects>, recorder: GameLogRecorder): void {
  for (const [card, effect] of effects) {
    if (effect.status === "unsupported") {
      const { reason, detail } = effect;
      recorder.record({ type: "unsupported-card", turn: 0, card, reason, detail });
    } else if (effect.status === "supported") {
      const { opponentFacing, ignoredParts } = effect.description;
      if (opponentFacing.length > 0)
        recorder.record({ type: "opponent-facing-card", turn: 0, card, parts: opponentFacing });
      if (ignoredParts.length > 0) recorder.record({ type: "ignored-parts-card", turn: 0, card, parts: ignoredParts });
    }
  }
}

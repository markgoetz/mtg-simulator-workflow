import type { CardData } from "../cardData/index.js";
import type { CardEffects } from "../effectSchema/index.js";
import { createGameLogRecorder, type GameLog } from "../gameLog/index.js";
import type { Action, PlayerAgent } from "../playerAgent/index.js";
import { Game } from "../rulesEngine/index.js";

export interface PlayGameOptions {
  commanders: CardData[];
  /** The cards to shuffle into the library, commanders excluded. */
  library: CardData[];
  seed: number;
  /** The Game's place in its Batch, counting from 1. */
  gameNumber: number;
  horizon: number;
  /** Each card's translated effect, by name, shared by every Game in the Batch. */
  effects: ReadonlyMap<string, CardEffects>;
  playerAgent: PlayerAgent;
}

/** A Player agent that never passes would otherwise loop forever. */
export const MAX_ACTIONS_PER_TURN = 200;

/** Hands each action a Player agent can choose to the Rules engine; a new action will not compile without one. */
const perform: Record<Exclude<Action["type"], "pass">, (game: Game, card: string) => void> = {
  "play-land": (game, card) => game.playLand(card),
  cast: (game, card) => game.cast(card),
  attack: (game, card) => game.attack(card),
  activate: (game, card) => game.activate(card),
};

/** Plays one Game to the Horizon, asking the Player agent for every decision, and returns its Game log. */
export default function playGame({
  commanders,
  library,
  seed,
  gameNumber,
  horizon,
  effects,
  playerAgent,
}: PlayGameOptions): GameLog {
  const recorder = createGameLogRecorder();
  const game = new Game({ commanders, library, seed, gameNumber, horizon, recorder, effects });

  game.start(playerAgent);
  while (!game.isOver()) {
    game.startTurn();
    for (let actions = 0; ; actions++) {
      const view = game.view();
      if (actions === MAX_ACTIONS_PER_TURN)
        throw new Error(`The Player agent took ${MAX_ACTIONS_PER_TURN} actions on turn ${view.turn} without passing`);
      const action = playerAgent.chooseAction(view);
      if (action.type === "pass") {
        game.pass();
        break;
      }
      recorder.record({ type: "decision", turn: view.turn, action });
      perform[action.type](game, action.card);
    }
    game.endTurn();
  }
  return recorder.log();
}

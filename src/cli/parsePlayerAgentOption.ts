import { heuristicAgent, scriptedAgent, type PlayerAgent } from "../playerAgent/index.js";

/** The Player agents --agent can choose, by name. "scripted" has no script, so it passes every turn. */
const PLAYER_AGENTS: Record<string, () => PlayerAgent> = {
  heuristic: heuristicAgent,
  scripted: () => scriptedAgent(),
};

export const DEFAULT_PLAYER_AGENT = "heuristic";

/**
 * Reads --agent: the name of the Player agent to play the Games with, the heuristic one by default. Returns a factory
 * so that each Game gets a fresh Player agent.
 */
export default function parsePlayerAgentOption(name: string = DEFAULT_PLAYER_AGENT): () => PlayerAgent {
  const create = Object.hasOwn(PLAYER_AGENTS, name) ? PLAYER_AGENTS[name] : undefined;
  if (!create) throw new Error(`--agent must be one of ${Object.keys(PLAYER_AGENTS).join(", ")}, got "${name}"`);
  return create;
}

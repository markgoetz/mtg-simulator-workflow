import { prepareEffects } from "../batch/index.js";
import type { ResolvedDecklist } from "../cardData/index.js";
import { cachedTranslator, findStaleTranslations } from "../effectCache/index.js";
import { recordedTranslator, type CardEffects, type EffectTranslator } from "../effectSchema/index.js";
import { createAnthropicClient, llmTranslator, type LlmClient } from "../llmTranslator/index.js";

/** What the CLI is given instead of the real LLM; tests inject these. */
export interface TranslationDeps {
  /** Translates the cards that have no fresh cached translation, in place of the LLM. */
  effectTranslator?: EffectTranslator;
  /** Stands in for the Anthropic API behind the LLM translator. */
  llmClient?: LlmClient;
  /** Where `ANTHROPIC_API_KEY` is read from; defaults to the process environment. */
  env?: Readonly<Record<string, string | undefined>>;
}

interface TranslateDecklistOptions {
  resolved: ResolvedDecklist;
  /** The effect cache directory. */
  directory: string;
  /** The model the LLM translator asks. */
  model: string;
  deps: TranslationDeps;
}

const LISTED_CARDS = 10;

function missingKeyMessage(stale: string[]): string {
  const listed = stale.slice(0, LISTED_CARDS).join(", ");
  const more = stale.length > LISTED_CARDS ? ` and ${stale.length - LISTED_CARDS} more` : "";
  const cards = stale.length === 1 ? "1 card needs" : `${stale.length} cards need`;
  return (
    `${cards} translating, but ANTHROPIC_API_KEY is not set. Set it to translate: ${listed}${more}. ` +
    "Cards already translated need no key."
  );
}

/**
 * Translates every card of the Decklist (or reads its cached translation) before any Game is played. The LLM is
 * needed only for cards without a fresh cache file, so a Decklist that is fully cached needs no API key; when some
 * cards are missing and there is no key, this fails before calling anything, naming how many.
 */
export default async function translateDecklist({
  resolved,
  directory,
  model,
  deps,
}: TranslateDecklistOptions): Promise<Map<string, CardEffects>> {
  let translator = deps.effectTranslator;
  if (translator === undefined) {
    const stale = findStaleTranslations({ resolved, directory });
    if (stale.length === 0) {
      // Every card is cached, so the cache never asks this translator.
      translator = recordedTranslator({});
    } else {
      const apiKey = (deps.env ?? process.env).ANTHROPIC_API_KEY;
      if (deps.llmClient === undefined && !apiKey) throw new Error(missingKeyMessage(stale));
      translator = llmTranslator({ client: deps.llmClient ?? createAnthropicClient({ apiKey: apiKey! }), model });
    }
  }
  return prepareEffects({ resolved, translator: cachedTranslator({ translator, directory }) });
}

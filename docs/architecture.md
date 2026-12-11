# Architecture

How the Commander goldfish simulator is put together: what each part does, how the parts depend on each other, and how a Decklist becomes Game logs and, later, Findings. Vocabulary follows `GLOSSARY.md`; the decisions behind this shape are in `docs/adr/`; the file-level rules are in `docs/development-standards.md`.

This document describes the system as built today and marks the parts that are planned but not yet in `src/` as _(planned)_, with the issue that delivers them.

## Goals that shape the design

- **Reproducible.** The same Decklist, seed, Horizon and scripted or heuristic Player agent produce the same Game log, event for event. All randomness comes from one seeded generator inside the rules engine.
- **Legal by construction.** The rules engine decides what is allowed; the Player agent only decides what to do. An illegal choice is recorded, not executed.
- **Findings come only from Game logs.** The report can never disagree with what happened in the Games, and any surprising number can be traced to a log.
- **LLM cost is paid once per card, not per Game.** Card effects are translated once into a validated, cached schema and executed deterministically (ADR 0001). Only the optional LLM Player agent spends tokens per Game.
- **Offline, fast tests.** Every external dependency (card cache, Player agent, effect translator, LLM client) is injected, so the test suite never touches the network or an LLM. Tests against a live LLM or the Scryfall API are out of scope and will never be added, not even as opt-in tests.

## The pipeline

```mermaid
flowchart LR
    file[/Decklist text file/] --> parse[decklist<br/>parseDecklist]
    cache[(Card cache<br/>data/cards)] --> resolve
    parse --> resolve[cardData<br/>resolveDecklist]
    resolve --> rules[commanderRules<br/>validateCommanderRules]
    rules -->|valid| batch[batch<br/>runBatch]
    agent[playerAgent] --> batch
    batch --> game[rulesEngine<br/>Game]
    game --> log[gameLog<br/>Game log]
    log --> files[/One JSON-lines file per Game<br/>results/&lt;decklist&gt;/seed-&lt;seed&gt;/gamelogs/]
    log --> findings[findings<br/>createCommanderCastTurnTally]
    findings --> out[/Batch summary and distribution<br/>table on stdout/]
    findings -.-> report[/Markdown + JSON report<br/>planned/]
```

1. **Parse.** `decklist/parseDecklist` turns a text export into a `Decklist`: one or two commanders and the remaining cards with quantities. It tolerates set and collector-number suffixes and reports malformed lines by line number.
2. **Resolve.** `cardData/resolveDecklist` matches every name against the Card cache (Scryfall Oracle bulk data loaded by `loadCardCache`), handling split and double-faced cards, and returns `CardData` for each card plus a list of names it could not find.
3. **Validate.** `commanderRules/validateCommanderRules` checks card count, unknown cards, color identity, singleton and Partner pairing, and returns every error at once. The CLI prints them as a Markdown table and stops.
4. **Play.** `batch/runBatch` plays the Batch: the number of Games in its configuration, each with a fresh Player agent and its own seed (the Batch seed plus the Game's number minus one, wrapping past `MAX_SEED`). `batch/playGame` builds each `Game`, settles the opening hand with the Player agent, then runs the turn loop to the Horizon (see below).
5. **Record.** Every shuffle, draw, Mulligan, decision and rules engine event goes through a `GameLogRecorder` into a sequence-numbered `GameLog`. Its `setup` event names the commanders, the Game's seed, its `gameNumber` in the Batch and the Horizon, so a Game log describes itself. `runBatch` keeps no Game logs: it hands each one to `deps.onGameLog` as soon as its Game ends, before the next Game starts, so a Batch's memory does not grow with its number of Games and the logs of the Games before a failed one are kept. In the CLI, a writer from `gameLog/createGameLogWriter` saves each to its own JSON-lines file (`game-001.jsonl`, …). The writer prepares its directory when it is created, so an unusable directory is refused before any Game is played.
6. **Report.** `findings/createCommanderCastTurnTally` counts, one Game log at a time and from the Game logs alone, the Games in which each commander was first cast on each turn up to the Horizon, and the CLI prints it as a Markdown table after a summary of the Batch. The full Markdown and JSON report is _(planned, #7)_.

## Modules

Each folder in `src/` is one glossary concept with an `index.ts` barrel as its only public surface (ADR 0002).

| Folder            | Responsibility                                                                                                                                                                                                                                                                       | Public surface                                                                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cli/`            | Parse arguments, read the file, call the domain folders, choose the Game log directory, return the text to print. No domain logic.                                                                                                                                                   | `runCli`                                                                                                                                                                                                                |
| `batch/`          | Validate the Batch configuration, resolve the Decklist into a library, and play the Games, each with its own seed: the turn loop between the rules engine and the Player agent.                                                                                                      | `runBatch`, `BatchConfig`, `BatchDeps`, `BatchResult`, `MAX_GAMES`, `MAX_SEED`                                                                                                                                          |
| `rulesEngine/`    | The `Game`: zones, seeded shuffle, opening hand and London mulligan, land drops, mana payment, tapping, summoning sickness, turn structure. Builds the Game view.                                                                                                                    | `Game`, `GameOptions`, `OpeningHandChooser`                                                                                                                                                                             |
| `playerAgent/`    | The `PlayerAgent` interface and its implementations: `heuristicAgent`, the CLI's agent, and `scriptedAgent` for tests.                                                                                                                                                               | `PlayerAgent`, `Action`, `MulliganDecision`, `heuristicAgent`, `scriptedAgent`                                                                                                                                          |
| `gameView/`       | The read-only `GameView` type: what a Player agent may see at a decision, including the cards it can cast now.                                                                                                                                                                       | `GameView`, `CastableView`, `CommanderView`, `PermanentView`                                                                                                                                                            |
| `gameLog/`        | The `GameLogEvent` union, the recorder, JSON-lines formatting, and a writer that saves each Game log to its own file as it is handed over.                                                                                                                                           | `GameLog`, `GameLogEvent`, `createGameLogRecorder`, `formatGameLog`, `createGameLogWriter`                                                                                                                              |
| `commanderRules/` | Deck-construction checks for Commander, each returning `CommanderRuleError`s.                                                                                                                                                                                                        | `validateCommanderRules`, `formatErrorsAsMarkdownTable`                                                                                                                                                                 |
| `cardData/`       | Load, download and query the Card cache; resolve Decklist names; oracle-text helpers.                                                                                                                                                                                                | `loadCardCache`, `downloadCardCache`, `resolveDecklist`, `CardData`, helpers                                                                                                                                            |
| `decklist/`       | Parse a text export into a `Decklist`.                                                                                                                                                                                                                                               | `parseDecklist`, `Decklist`                                                                                                                                                                                             |
| `effectSchema/`   | The effect schema, its validator, the `EffectTranslator` interface and `recordedTranslator`.                                                                                                                                                                                         | `translateCard`, `validateTranslation`, `recordedTranslator`, schema types                                                                                                                                              |
| `effectCache/`    | A file cache in front of an effect translator: one JSON file per card in `data/effects/`, reused until the card's oracle text or the schema version changes.                                                                                                                         | `cachedTranslator`, `DEFAULT_EFFECTS_DIRECTORY`                                                                                                                                                                         |
| `llmTranslator/`  | The LLM effect translator: it asks a model for a translation of each face of a card as structured output and checks the answer against the effect schema. The prompt holds the rules for what a translation may leave out. `createAnthropicClient` is the thin adapter over the SDK. | `llmTranslator`, `createAnthropicClient`, `DEFAULT_TRANSLATOR_MODEL`, `LlmClient`                                                                                                                                       |
| `findings/`       | Findings computed from Game logs only: today the commander cast turns, tallied one Game log at a time into their distribution across a Batch. Coverage and the report writers are _(planned, #7, #10)_.                                                                              | `commanderCastTurns`, `createCommanderCastTurnTally`, `commanderCastTurnDistribution`, `formatCommanderCastTurnDistribution`, the per-turn tallies (`createLandCountTally`, `createManaSpentTally`, `createSpellTally`) |

Entry points sit outside the folders and hold no logic: `src/main.ts` (the `npm run decklist` CLI) and `scripts/refreshCards.ts` (`npm run cards:refresh`, which downloads the Card cache into the gitignored `data/cards/`).

## Dependency direction

Each module is grouped under the pipeline step it carries out, with the steps in order from left to right. Dependencies never form a cycle. To keep the diagram readable it shows the edges that define the architecture; the table after it lists every import.

```mermaid
flowchart LR
    cli["cli (drives every step)"]
    subgraph validate["Validate"]
        commanderRules
    end
    subgraph resolve["Resolve"]
        cardData
    end
    subgraph parse["Parse"]
        decklist
    end
    subgraph play["Play"]
        batch
        rulesEngine
        playerAgent
        gameView
        effectSchema
        effectCache
        llmTranslator
    end
    subgraph record["Record"]
        gameLog
    end
    subgraph report["Report"]
        findings
    end

    cli ~~~ decklist
    cli --> commanderRules
    cli --> batch
    cli --> findings
    commanderRules --> cardData
    gameView ---> cardData
    cardData ---> decklist
    batch --> rulesEngine
    batch --> playerAgent
    rulesEngine --> gameView
    playerAgent --> gameView
    rulesEngine --> effectSchema
    effectSchema --> cardData
    cli --> effectCache
    cli --> llmTranslator
    llmTranslator --> effectSchema
    llmTranslator --> cardData
    batch --> effectSchema
    effectCache --> effectSchema
    effectCache --> cardData
    rulesEngine --> gameLog
    findings --> gameLog
```

Dotted edges and boxes are planned. Most folders also use the `CardData` and `Decklist` types; those edges are left out of the diagram and listed in the table.

| Folder           | Imports today                                                                                                                           |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `cli`            | `batch`, `commanderRules`, `findings`, `playerAgent`, `effectSchema`, `effectCache`, `llmTranslator`, `gameLog`, `cardData`, `decklist` |
| `batch`          | `rulesEngine`, `playerAgent`, `effectSchema`, `gameLog`, `cardData`, `decklist`                                                         |
| `commanderRules` | `cardData`, `decklist`                                                                                                                  |
| `rulesEngine`    | `gameView`, `gameLog`, `effectSchema`, `cardData`                                                                                       |
| `effectSchema`   | `cardData`                                                                                                                              |
| `llmTranslator`  | `effectSchema`, `cardData`                                                                                                              |
| `effectCache`    | `effectSchema`, `cardData`                                                                                                              |
| `playerAgent`    | `gameView`, `cardData`                                                                                                                  |
| `findings`       | `gameLog`                                                                                                                               |
| `gameView`       | `cardData`                                                                                                                              |
| `gameLog`        | —                                                                                                                                       |
| `cardData`       | `decklist`                                                                                                                              |
| `decklist`       | —                                                                                                                                       |

The rules that matter, all enforced by `npm run check:deps` (`.dependency-cruiser.cjs`):

- **One way only.** Nothing imports `cli`; only `cli` imports `batch`. `cli` hands the Game logs `runBatch` returns to `findings`, which reads nothing else.
- **The rules engine and the Player agent never import each other.** They meet only in `batch`, and the Player agent sees the Game only through `GameView`. This is what lets an LLM agent, a heuristic agent and a scripted agent be swapped without touching the engine.
- **`gameView` and `gameLog` are leaves** below the engine, the agent and the batch.
- **Barrels only.** A folder is imported through its `index.ts`, never a deep path.

`rulesEngine` does not depend on `playerAgent` even for the opening hand: it declares the narrower `OpeningHandChooser` interface, which any `PlayerAgent` satisfies structurally.

## Inside a Game

```mermaid
sequenceDiagram
    participant B as batch (playGame)
    participant G as rulesEngine (Game)
    participant A as Player agent
    participant R as GameLogRecorder

    B->>G: new Game({commanders, library, seed, gameNumber, horizon, recorder})
    B->>G: start(agent)
    G->>R: setup, shuffle
    loop until keep
        G->>A: chooseMulligan(view)
        G->>R: draw ×7, mulligan / keep
    end
    G->>A: chooseBottom(view, n)
    loop each turn until Horizon
        B->>G: startTurn()  (untap, reset land drop, draw)
        loop until pass (max 200 actions)
            B->>G: view()
            B->>A: chooseAction(view)
            B->>R: decision
            B->>G: playLand / cast / attack / activate
            G->>R: event, or illegal-action with reason
        end
        B->>G: pass(), endTurn()
    end
    B-->>B: recorder.log() → GameLog, handed to deps.onGameLog
```

Notes on the design:

- **The Game is a state machine with a narrow command API** (`playLand`, `cast`, `attack`, `activate`, `pass`). Each command either changes state and records an event or records an `illegal-action` with a human-readable reason. It never throws for a bad choice, so a weak Player agent produces a readable log instead of a crash.
- **`batch` owns the loop, `Game` owns the rules.** The `perform` table in `playGame.ts` maps every non-pass `Action` to a `Game` command; it is typed so that adding an `Action` variant fails to compile until it is wired up.
- **Determinism.** `createRandom(seed)` seeds a 32-bit generator used for the shuffle and Mulligan reshuffles. Seeds range over `0..MAX_SEED`. Game _n_ of a Batch is seeded with the Batch seed plus _n_ − 1, so any Game can be replayed alone with its own seed and one Game. The CLI picks a Batch seed when none is given and prints it; each `setup` event records its Game's seed.
- **Errors name the Game.** An error while playing a Game is rethrown as `Game n of N (seed s) failed: …`, with the original as its cause.
- **Mana.** `parseManaCost` parses a cost; `payWithPermanents` lists what each untapped permanent can add (from its effect description's `tapForMana`, or `landMana` reading a land's oracle text when it has no translation), leaving out creatures with summoning sickness; `payManaCost` finds an assignment of mana to symbols, paying generic mana a whole permanent at a time so a two-mana source such as Sol Ring is not half-wasted.
- **Card effects.** Before the first Game, and before the CLI touches the results folder, `prepareEffects` asks the effect translator (wrapped in `cachedTranslator`) for every card of the Decklist once. The CLI chooses the translator in `translateDecklist`: it first asks `findStaleTranslations` which cards have no fresh cache file; if none, no LLM is built and no `ANTHROPIC_API_KEY` is needed; otherwise it fails before calling anything, naming how many cards are missing, when there is no key, and builds the `llmTranslator` (model from `--translator-model`) when there is. Each translator checks its own output against the effect schema (`parseTranslation`) and rejects with an `InvalidTranslationError` when it does not match: `cachedTranslator` asks once more, then `prepareEffects` marks the card unsupported ("translation failed validation"); `translateCard` then picks the front face; a translator that fails stops the Batch before any Game and keeps the cache files already written. `runBatch` receives the resulting effects. A translation has one entry per card face and the rules engine plays the front face; `effectSchemaVersion` is bumped whenever the schema changes, and a test fails until it is. The `Game` receives the result per card: _supported_ (an `EffectDescription`), _unsupported_ (with the reason "does not fit the schema" or "translation failed validation") or _untranslated_ (played with no effect; only a translator with no answer for a card, such as a test's `recordedTranslator`, produces it). The setup of each Game log records an `unsupported-card` event per unsupported card, an `opponent-facing-card` event per card with opponent-facing parts and an `ignored-parts-card` event per card with Ignored parts. The rules engine refuses to cast or play an unsupported card and leaves it out of `castable`. When a supported card is cast, `resolveEffects` carries out its `onResolve` effects (draw, search the library for a land, put a land from hand onto the battlefield) and records each in the Game log; opponent-facing parts do nothing.

## Seams and test strategy

The main test seam is `runBatch({ decklist, config, deps })`, where `config` holds the seed, the Horizon and the number of Games, and `deps` the Card cache, `createPlayerAgent`, which makes a fresh Player agent for each Game, and `onGameLog`, which receives each Game log as its Game ends (tests collect them in an array). A fixture Card cache, a seeded shuffle and a `scriptedAgent` make every Game log exactly predictable, so most behaviour (parsing, resolution, mulligans, mana, the Horizon) is tested by asserting on Game log events rather than on engine internals.

Injected dependencies:

| Dependency        | Production                                       | Tests                                               |
| ----------------- | ------------------------------------------------ | --------------------------------------------------- |
| Card cache        | `data/cards/` downloaded by `cards:refresh`      | `src/*/fixtures/*.jsonl`                            |
| Player agent      | `heuristicAgent`, or LLM _(#12)_                 | `scriptedAgent`; `heuristicAgent` for its own rules |
| Effect translator | `llmTranslator` behind the `data/effects/` cache | `recordedTranslator` over recorded translations     |
| LLM client        | Anthropic API, key from `ANTHROPIC_API_KEY`      | fake client with known token counts                 |
| Scryfall API      | `downloadCardCache`, via `cards:refresh`         | never called; fixture Card cache                    |

Cross-folder CLI tests in `test/` run the real process against fixture Decklists, each in a fresh temporary working directory so the default Game log directory never lands in the repo.

**Live LLM and Scryfall API tests are out of scope.** No test calls a live LLM or the Scryfall API, and there will be no opt-in, environment-gated or manual live test suite either. The code that talks to these services (the LLM client and `downloadCardCache`) stays a thin adapter behind an injected interface. Everything above it is tested with fakes and fixtures, and the adapters themselves are checked by running the tool, not by a test.

## Data on disk

| Path                                       | Contents                                                                                                                                                                                                                                                          | In git |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `data/cards/`                              | Scryfall Oracle bulk download (the Card cache)                                                                                                                                                                                                                    | no     |
| `data/effects/`                            | One validated effect translation per card (committed; written by the CLI for cards not yet translated)                                                                                                                                                            | yes    |
| `decks/`                                   | The user's own Decklists                                                                                                                                                                                                                                          | no     |
| `results/<decklist>/seed-<seed>/gamelogs/` | One Game log per Game (`game-001.jsonl`, …), written by the CLI when `--logs` is not given, in a folder named after the Decklist file. Playing the same Decklist file and seed again empties it first; a `--logs` directory that is not empty is refused instead. | no     |

## Where the planned work fits

| Issue                           | Lands in                                       | Effect on the architecture                                                |
| ------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------- |
| #25 Commander and commander tax | `rulesEngine`                                  | Casting from the command zone; a new `Action` or `cast` source.           |
| #9 LLM effect translator        | `effectSchema`, `effectCache`, `llmTranslator` | Injectable translator plus the `data/effects/` cache.                     |
| #7 Findings and reports         | `findings`                                     | Distributions from Game logs; Markdown and JSON reports.                  |
| #10 Coverage                    | `findings`, `batch`                            | Coverage figure and a threshold that refuses a skewed Batch.              |
| #11, #12 LLM Player agent       | `playerAgent`                                  | Another `PlayerAgent`, choosable per Batch.                               |
| #13 Cost cap                    | `batch`                                        | A token budget; a Batch that hits it stops cleanly and is marked partial. |
| #14 Claude Code skill           | outside `src/`                                 | A thin wrapper over the CLI.                                              |

## Open points

- **`commanderRules/` is not in the dependency direction in `docs/development-standards.md`.** It sits beside `batch` under `cli` and uses `cardData` and `decklist`. The standards' folder list and dependency rule should name it.
- **"Run" versus "Batch".** The spec (#1) and some issues say "Run"; `GLOSSARY.md` uses Batch and lists Run under _Avoid_. Code and new docs use Batch.
- **A Batch stopped partway.** Each Game log is written as its Game ends, so when a Game fails the CLI reports where the logs of the Games before it are, and the cost cap (#13) can stop a Batch between Games without losing its logs. How a partial Batch is marked in its report is still to be decided with #13.

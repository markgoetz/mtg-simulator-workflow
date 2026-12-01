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
    log --> findings[findings<br/>planned]
    findings --> report[/Markdown + JSON report/]
    log --> out[/JSON lines on stdout<br/>today/]
```

1. **Parse.** `decklist/parseDecklist` turns a text export into a `Decklist`: one or two commanders and the remaining cards with quantities. It tolerates set and collector-number suffixes and reports malformed lines by line number.
2. **Resolve.** `cardData/resolveDecklist` matches every name against the Card cache (Scryfall Oracle bulk data loaded by `loadCardCache`), handling split and double-faced cards, and returns `CardData` for each card plus a list of names it could not find.
3. **Validate.** `commanderRules/validateCommanderRules` checks card count, unknown cards, color identity, singleton and Partner pairing, and returns every error at once. The CLI prints them as a Markdown table and stops.
4. **Play.** `batch/runBatch` builds a `Game`, settles the opening hand with the Player agent, then runs the turn loop to the Horizon (see below).
5. **Record.** Every shuffle, draw, Mulligan, decision and rules engine event goes through a `GameLogRecorder` into a sequence-numbered `GameLog`.
6. **Report** _(planned, #7)_. `findings/` computes per-turn distributions from the Game logs and writes a Markdown report and a JSON file. Today the CLI prints the single Game log as JSON lines instead.

## Modules

Each folder in `src/` is one glossary concept with an `index.ts` barrel as its only public surface (ADR 0002).

| Folder                              | Responsibility                                                                                                                                                    | Public surface                                                               |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `cli/`                              | Parse arguments, read the file, call the domain folders, return the text to print. No domain logic.                                                               | `runCli`                                                                     |
| `batch/`                            | Validate the Batch configuration, resolve the Decklist into a library, and drive Games: the turn loop between the rules engine and the Player agent.              | `runBatch`, `BatchConfig`, `BatchDeps`, `BatchResult`                        |
| `rulesEngine/`                      | The `Game`: zones, seeded shuffle, opening hand and London mulligan, land drops, mana payment, tapping, summoning sickness, turn structure. Builds the Game view. | `Game`, `GameOptions`, `OpeningHandChooser`                                  |
| `playerAgent/`                      | The `PlayerAgent` interface and its implementations. Today: `scriptedAgent` for tests.                                                                            | `PlayerAgent`, `Action`, `MulliganDecision`, `scriptedAgent`                 |
| `gameView/`                         | The read-only `GameView` type: what a Player agent may see at a decision.                                                                                         | `GameView`, `PermanentView`                                                  |
| `gameLog/`                          | The `GameLogEvent` union, the recorder, and JSON-lines formatting.                                                                                                | `GameLog`, `GameLogEvent`, `createGameLogRecorder`, `formatGameLog`          |
| `commanderRules/`                   | Deck-construction checks for Commander, each returning `CommanderRuleError`s.                                                                                     | `validateCommanderRules`, `formatErrorsAsMarkdownTable`                      |
| `cardData/`                         | Load, download and query the Card cache; resolve Decklist names; oracle-text helpers.                                                                             | `loadCardCache`, `downloadCardCache`, `resolveDecklist`, `CardData`, helpers |
| `decklist/`                         | Parse a text export into a `Decklist`.                                                                                                                            | `parseDecklist`, `Decklist`                                                  |
| `effectSchema/` _(planned, #8, #9)_ | The effect schema, its validator and the injectable effect translator. Validated translations live in `data/effects/`, one JSON file per card.                    | —                                                                            |
| `findings/` _(planned, #7, #10)_    | Findings, coverage and the report writers. Reads Game logs only.                                                                                                  | —                                                                            |

Entry points sit outside the folders and hold no logic: `src/main.ts` (the `npm run decklist` CLI) and `scripts/refreshCards.ts` (`npm run cards:refresh`, which downloads the Card cache into the gitignored `data/cards/`).

## Dependency direction

Each module is grouped under the pipeline step it carries out, with the steps in order from left to right. Arrows point from a module to the module it imports, so an arrow pointing left means a later step depends on an earlier one. Dependencies still never form a cycle. To keep the diagram readable it shows the edges that define the architecture; the table after it lists every import.

```mermaid
flowchart LR
    cli["cli (drives every step)"]

    subgraph parse["Step 1 · Parse"]
        decklist
    end
    subgraph resolve["Step 2 · Resolve"]
        cardData
    end
    subgraph validate["Step 3 · Validate"]
        commanderRules
    end
    subgraph play["Step 4 · Play"]
        batch
        rulesEngine
        playerAgent
        gameView
        effectSchema["effectSchema (planned)"]
    end
    subgraph record["Step 5 · Record"]
        gameLog
    end
    subgraph report["Step 6 · Report"]
        findings["findings (planned)"]
    end

    %% Backward dependencies are written earlier <--> later so the layout keeps
    %% the steps in pipeline order; linkStyle then drops the later end's arrowhead.
    %% Link indices count every link above, including the invisible ~~~ one.
    cli ~~~ decklist
    cli --> commanderRules
    cli --> batch
    decklist <--> cardData
    cardData <--> commanderRules
    cardData <--> gameView
    batch --> rulesEngine
    batch --> playerAgent
    rulesEngine --> gameView
    playerAgent --> gameView
    rulesEngine -.-> effectSchema
    rulesEngine --> gameLog
    batch -.-> findings
    gameLog <-.-> findings

    linkStyle 3,4,5,13 marker-end:none
```

Dotted edges and boxes are planned. Most folders also use the `CardData` and `Decklist` types; those edges are left out of the diagram and listed in the table.

| Folder           | Imports today                                                               |
| ---------------- | --------------------------------------------------------------------------- |
| `cli`            | `batch`, `commanderRules`, `playerAgent`, `gameLog`, `cardData`, `decklist` |
| `batch`          | `rulesEngine`, `playerAgent`, `gameLog`, `cardData`, `decklist`             |
| `commanderRules` | `cardData`, `decklist`                                                      |
| `rulesEngine`    | `gameView`, `gameLog`, `cardData`                                           |
| `playerAgent`    | `gameView`, `cardData`                                                      |
| `gameView`       | `cardData`                                                                  |
| `gameLog`        | —                                                                           |
| `cardData`       | `decklist`                                                                  |
| `decklist`       | —                                                                           |

The rules that matter, all enforced by `npm run check:deps` (`.dependency-cruiser.cjs`):

- **One way only.** Nothing imports `cli`; only `cli` imports `batch`.
- **The rules engine and the Player agent never import each other.** They meet only in `batch`, and the Player agent sees the Game only through `GameView`. This is what lets an LLM agent, a heuristic agent and a scripted agent be swapped without touching the engine.
- **`gameView` and `gameLog` are leaves** below the engine, the agent and the batch.
- **Barrels only.** A folder is imported through its `index.ts`, never a deep path.

`rulesEngine` does not depend on `playerAgent` even for the opening hand: it declares the narrower `OpeningHandChooser` interface, which any `PlayerAgent` satisfies structurally.

## Inside a Game

```mermaid
sequenceDiagram
    participant B as batch (runBatch)
    participant G as rulesEngine (Game)
    participant A as Player agent
    participant R as GameLogRecorder

    B->>G: new Game({commanders, library, seed, horizon, recorder})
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
    B-->>B: recorder.log() → GameLog
```

Notes on the design:

- **The Game is a state machine with a narrow command API** (`playLand`, `cast`, `attack`, `activate`, `pass`). Each command either changes state and records an event or records an `illegal-action` with a human-readable reason. It never throws for a bad choice, so a weak Player agent produces a readable log instead of a crash.
- **`batch` owns the loop, `Game` owns the rules.** The `perform` table in `runBatch.ts` maps every non-pass `Action` to a `Game` command; it is typed so that adding an `Action` variant fails to compile until it is wired up.
- **Determinism.** `createRandom(seed)` seeds a 32-bit generator used for the shuffle and Mulligan reshuffles. Seeds range over `0..MAX_SEED`; the CLI picks one when none is given and the `setup` event records it.
- **Mana.** `parseManaCost` parses a cost; `landMana` lists what each untapped land can produce (colorless or commander-identity-restricted for "any color" lands); `payManaCost` finds an assignment of lands to symbols. Only lands produce mana today.
- **Card effects are not resolved yet.** A cast permanent goes to the battlefield and anything else to the graveyard, with no effect. Effects arrive through the effect schema _(planned, #8)_.

## Seams and test strategy

The main test seam is `runBatch(decklist, config, deps)`. A fixture Card cache, a seeded shuffle and a `scriptedAgent` make every Game log exactly predictable, so most behaviour (parsing, resolution, mulligans, mana, the Horizon) is tested by asserting on Game log events rather than on engine internals.

Injected dependencies:

| Dependency                    | Production                                  | Tests                               |
| ----------------------------- | ------------------------------------------- | ----------------------------------- |
| Card cache                    | `data/cards/` downloaded by `cards:refresh` | `src/*/fixtures/*.jsonl`            |
| Player agent                  | heuristic _(#26)_ or LLM _(#12)_            | `scriptedAgent`                     |
| Effect translator _(planned)_ | LLM, cached in `data/effects/` _(#9)_       | recorded translations               |
| LLM client _(planned)_        | Anthropic API, key from `ANTHROPIC_API_KEY` | fake client with known token counts |
| Scryfall API                  | `downloadCardCache`, via `cards:refresh`    | never called; fixture Card cache    |

Cross-folder CLI tests in `test/` run the real process against fixture Decklists.

**Live LLM and Scryfall API tests are out of scope.** No test calls a live LLM or the Scryfall API, and there will be no opt-in, environment-gated or manual live test suite either. The code that talks to these services (the LLM client and `downloadCardCache`) stays a thin adapter behind an injected interface. Everything above it is tested with fakes and fixtures, and the adapters themselves are checked by running the tool, not by a test.

## Data on disk

| Path                        | Contents                                       | In git |
| --------------------------- | ---------------------------------------------- | ------ |
| `data/cards/`               | Scryfall Oracle bulk download (the Card cache) | no     |
| `data/effects/` _(planned)_ | One validated effect translation per card      | yes    |
| `decks/`                    | The user's own Decklists                       | no     |

## Where the planned work fits

| Issue                              | Lands in                      | Effect on the architecture                                                         |
| ---------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------- |
| #25 Commander and commander tax    | `rulesEngine`                 | Casting from the command zone; a new `Action` or `cast` source.                    |
| #26 Heuristic Player agent         | `playerAgent`                 | The default production agent instead of `scriptedAgent`.                           |
| #6 Batch with seeds and Horizon    | `batch`, `cli`                | `runBatch` plays many Games, deriving one seed per Game from the Batch seed.       |
| #8 Execute structured card effects | `effectSchema`, `rulesEngine` | The engine executes validated effect descriptions; unsupported cards get a reason. |
| #9 LLM effect translator           | `effectSchema`                | Injectable translator plus the `data/effects/` cache.                              |
| #7 Findings and reports            | `findings`                    | Distributions from Game logs; Markdown and JSON reports.                           |
| #10 Coverage                       | `findings`, `batch`           | Coverage figure and a threshold that refuses a skewed Batch.                       |
| #11, #12 LLM Player agent          | `playerAgent`                 | Another `PlayerAgent`, choosable per Batch.                                        |
| #13 Cost cap                       | `batch`                       | A token budget; a Batch that hits it stops cleanly and is marked partial.          |
| #14 Claude Code skill              | outside `src/`                | A thin wrapper over the CLI.                                                       |

## Open points

- **`commanderRules/` is not in the dependency direction in `docs/development-standards.md`.** It sits beside `batch` under `cli` and uses `cardData` and `decklist`. The standards' folder list and dependency rule should name it.
- **"Run" versus "Batch".** The spec (#1) and some issues say "Run"; `GLOSSARY.md` uses Batch and lists Run under _Avoid_. Code and new docs use Batch.
- **Where Game logs go for a large Batch.** Today they are returned in memory and printed. With hundreds of Games and an LLM agent, they will probably need to be written to disk as they complete, both for memory and so that a Batch stopped by the cost cap keeps its logs.

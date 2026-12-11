# mtg-simulator-workflow

This repository represents an agentic workflow to simulate playtesting Magic the Gathering Commander decks. The goal is to load a decklist from a local text file, iterate through hundreds of simulated games, and compile the findings of what the deck was able to do within the first six turns.

## Usage

Run the CLI with the path to a Decklist text export. It checks the Decklist against Commander rules, plays a Batch of Games, writes one Game log per Game and prints the commander cast turn distribution. The `decks/` folder is gitignored, so it is a good place to keep your own:

```sh
npm run decklist -- decks/atraxa.txt
npm run decklist -- decks/atraxa.txt --commander "Atraxa, Praetors' Voice"  # name the commander explicitly
npm run decklist -- decks/atraxa.txt --seed 42 --games 500 --horizon 4  # same seed, same Games
npm run decklist -- decks/atraxa.txt --agent scripted  # a Player agent that passes every turn
npm run decklist -- decks/atraxa.txt --logs /tmp/atraxa-logs  # write the Game logs somewhere else
npm run decklist -- decks/atraxa.txt --translator-model claude-sonnet-5-5  # translate new cards with another model
```

The output is a summary of the Batch and a Markdown table of how many Games first cast each commander on each turn. For example, with the test fixture `test/fixtures/marwyn-decklist.txt` (Marwyn and 99 Forests, run with `--cards src/cardData/fixtures/oracle-cards-sample.jsonl`):

```
Seed: 42
Games: 100
Horizon: 6
Player agent: heuristic
Game logs: results/marwyn-decklist/seed-42/gamelogs

| Commander | Turn 1 | Turn 2 | Turn 3 | Turn 4 | Turn 5 | Turn 6 | Not cast |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Marwyn, the Nurturer | 0 (0%) | 0 (0%) | 100 (100%) | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) |
```

- `--games` is the number of Games in the Batch, 100 by default.
- `--seed` is the Batch seed. Without it a random seed is chosen and printed. Game _n_ is seeded with the Batch seed plus _n_ − 1, and each Game log's `setup` event records its seed, so any single Game can be replayed with `--seed <its seed> --games 1`. The replay's Game log has the same events except that its `setup` event says `gameNumber: 1`. Add `--logs <folder>` to keep it out of `results/<decklist>/seed-<its seed>/gamelogs`, which a replay would otherwise empty.
- `--horizon` is the number of turns to play, six by default.
- `--agent` picks the Player agent: `heuristic` (the default) plays a land and casts what it can afford each turn, the commander first; `scripted` passes every turn.
- `--logs` is the folder for the Game logs, one JSON-lines file per Game, with the Game number padded to as many digits as `--games` has (`game-001.jsonl` for 100 Games, `game-00001.jsonl` for 20,000). By default they go to `results/<decklist>/seed-<seed>/gamelogs/`, named after the Decklist file without its extension; the folder is gitignored and emptied first when the same Decklist file and seed are played again, so give a new version of a deck its own file name to keep both sets of logs. A folder given with `--logs` must be empty.
- `--effects` is the folder of cached card translations, `data/effects` by default (see below).
- `--translator-model` is the model that translates cards that are not cached yet, `claude-haiku-5-5` by default.

### Card translations

Before the first Game, every card of the Decklist is translated once into the effect schema (ADR 0001) and the translation is saved as `data/effects/<card>.json`, so no card is ever translated twice. The translation is redone when the card's oracle text or the schema version changes, not when the model changes. Do not edit these files by hand.

- Cards that are not cached are translated by an LLM, which needs an `ANTHROPIC_API_KEY` environment variable and spends tokens. Without the key the Batch stops before any Game and says how many cards need translating. A Decklist whose cards are all cached needs no key.
- If the API fails, the Batch stops before any Game and keeps the translations already saved. If the model's answer does not match the schema, it is asked once more; if that fails too, the card is unsupported and nothing is saved.
- A card still plays when part of it cannot be expressed in the schema, as long as leaving that part out cannot make the deck look better than it is. The Game log lists these Ignored parts.

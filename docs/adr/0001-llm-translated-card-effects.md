# Card effects are LLM-translated once into a cached schema, then executed deterministically

Commander decks use hundreds of distinct card effects, which is too many to hand-code. We have an LLM translate each card's oracle text once into a structured effect description, validated against a fixed schema and cached per card. The rules engine executes only that description, so games stay reproducible and cheap. Cards that do not fit the schema, or whose translation fails validation, become unsupported cards and are reported with a reason.

A card does not have to be expressed completely to fit. Parts the schema cannot express are listed as ignored parts, as long as leaving them out cannot make the deck look better than it is (a land's condition for entering tapped is the one exception). A card with a drawback that cannot be ignored on those terms does not fit.

## Considered Options

- **Hand-coded effects per card.** Fully deterministic, but the per-card table grows slowly and most decks would be mostly unsupported at first.
- **Player agent narrates effect outcomes at play time.** Rejected: outcomes would not be reproducible or trustworthy, and every game would pay LLM cost for rules resolution.
- **Only completely expressed cards fit.** Rejected: most real cards have an ability the schema lacks, often the commander's, and a card that is never cast distorts the findings far more than an ignored ability does.

## Consequences

- The effect schema is the core contract. Supporting a new kind of card means extending the schema, not patching the engine.
- Translations must be validated and cached, and a wrong translation is worse than an unsupported card, so failures are left unsupported.

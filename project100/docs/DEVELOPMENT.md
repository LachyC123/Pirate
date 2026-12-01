# Development

## Development passes

| Pass | Scope | Status |
|---|---|---|
| 1 Technical foundation | Server, client, tick loop, seeded world generation, camera, rendering, SQLite | Done |
| 2 Survival | Movement, A* pathfinding, resources, needs, inventory, weight, permanent death | Done |
| 3 Genuine AI | Provider abstraction (Anthropic SDK, OpenAI-compatible, Gemini), context, strict schema, validation, scheduler, budget reservations, rate limits, backoff, fair time | Done. Verified with the mock pipeline, fault-injection tests and wire-format tests against a fake endpoint. **No live provider call was possible in the development environment (no API key)**, so run the controlled live test in EXPERIMENTS.md first |
| 4 Identity & memory | Personalities, backgrounds, skills, multi-level private memory, retrieval, consolidation, nightly reflection, limited perception, inspector | Done |
| 5 Communication & relationships | Physical speech, conversations, overhearing, name learning, proposals, commitments, nine relationship dimensions, personality-modulated updates, model interpretations | Done |
| 6 Construction & economy | 17 structure types, collaborative sites, crafting (21 recipes), storage and ownership, theft detection, farming, trade, gifts, recorded currency, obligations | Done |
| 7 Factions & governance | Groups, decision rules, admission policies, proposals and voting, rules, roles, leaders, expulsion, dissolution, treasury | Done |
| 8 Combat & diplomacy | Melee and ranged combat, ammunition, cover, armour, bleeding, surrender, reflex stances, medical treatment, wildlife, inter-group relations, non-aggression tracking, betrayal detection | Done |
| 9 Scaling | Benchmarks at 10/25/50/100 agents (see TESTING.md), staggered perception, spatial hash, batched DB writes | Done |
| 10 Dashboard & analytics | Setup, agent list and filters, inspector with decision audit, overlays, minimap, event feed, history archive, analytics, exports, experiments, replay | Done |
| 11 Visual polish | Procedural pixel-art module, day/night lighting, weather, water glints, campfire animation, speech and thought bubbles, effects, synthesised ambience and event cues | Done |
| 12 Final testing | Automated tests, headless multi-day runs, persistence and branching, browser checks | Done, with the live-provider caveat above |

## Extending

- **New action:** add the type to `ACTION_TYPES` (and the JSON schema) in `src/shared/decision.ts`, validate it in `beginAction()` and execute it in `stepTask()` (`src/server/sim/actions.ts`), describe it in `systemPrompt()` and `docs/DECISION_SCHEMA.md`, and optionally teach the traditional baseline to use it.
- **New provider:** implement `Provider` (`src/server/ai/providers/base.ts`), register it in `registry.ts`, add its id to `PROVIDER_IDS`, its prices to `config/pricing.json`, and its key to `.env.example`.
- **New structure or item:** add it to `STRUCTURES` / `ITEMS` / `RECIPES` in `src/shared/catalog.ts` and draw it in `src/client/game/art/`. The prompt picks it up automatically.
- **New overlay:** add it to `OVERLAYS` in `src/client/store.ts` and draw it in `WorldScene.drawOverlays()`.

Keep the principles: the world validates everything, agents only know what they perceive, nothing in prompts suggests goals or strategies, and anything that is not a genuine language-model decision is labelled.

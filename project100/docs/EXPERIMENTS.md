# Running experiments

## Configuration reference

All settings are in the setup screen and validated by `ExperimentConfigSchema` (`src/shared/config.ts`).

| Setting | Default | Meaning |
|---|---|---|
| Model groups | 100 × Claude Opus 5.5 | Up to 8 groups; each sets agent count, controller (language model / traditional / mock), provider, model, memory profile (full + reflection / one day / none) and reasoning effort |
| Seed | random | Same seed and settings produce the same world, spawn points, personalities and starting kit |
| Map size | medium | small 128×96, medium 192×144, large 256×192 tiles |
| Spawning | scattered | Scattered spawns are rejection-sampled so every survivor has fresh water within ~28 tiles and food within ~20; model groups are shuffled across spawn points |
| Resource abundance / regeneration | 1 / 1 | Node density and food amounts / regrowth, fish and animal respawn |
| Difficulty | normal | Need decay, cold, wolf aggression |
| Starting equipment | basic | none, basic (berries, a tin, a bandage), random kit |
| Combat lethality | 1 | Damage multiplier |
| Personality | random | random (wide), moderate, identical (all traits 50, same background and skills) |
| Time mode | fair | fair = the clock waits for idle agents' decisions; real time = the world never waits |
| Day length | 360 s | Real seconds per in-world day at 1× |
| Max / min minutes between decisions | 150 / 10 | Routine check-in interval; minimum gap except urgent events |
| Hearing range | 6 | Tiles (10 inside a meeting circle) |
| Memories per decision | 18 | Retrieved memories included in each context |
| Nightly reflection | on | One extra request per full-memory LLM agent per night |
| Concurrency, requests/minute, timeout, max output tokens | 8, 120, 90 s, 3000 | Provider throughput controls |
| Spending limit | $10 | Hard limit with reservations |
| When the AI is unavailable | pause | pause / wait / traditional fallback (labelled) |
| Max days, victory | 0 (none), none | Ends the run automatically |
| Sandbox | off | Enables observer interventions (always recorded) |
| Shrinking zone | off | Battle-royale safe zone from day 1 |
| Endgame | off | Normal play until the chosen day, then a safe zone (announced a day ahead, centred on liveable land with fresh water) closes over the chosen number of days to a radius of 14; damage outside grows as it closes. The run ends when one person or one group is left |
| Seasons | off | Spring/summer/autumn/winter, N days each; winter nearly stops plant growth and makes nights deadly |
| Supply drops | off | rare (every 1.5–3 days) or frequent (every 0.5–1.2 days) crates of gear, marked by red smoke visible ~55 tiles away |
| Store prompts | on | Compressed prompts kept for auditing |
| Autosave | 240 min | In-world minutes between automatic snapshots |

## Presets

| Preset | What changes |
|---|---|
| Standard civilization | 100 agents on one model, moderate resources |
| Extreme scarcity | abundance 0.35, regeneration 0.4, harsh, no starting kit |
| AI model competition | 4 × 25 agents: Claude Opus 5.5, Claude Sonnet 5.5, OpenAI, Gemini (edit models to suit) |
| Identical minds | every agent identical in personality, background and skills |
| Memory experiment | 34 full memory / 33 one-day memory / 33 no memory, same model |
| Traditional AI versus LLM | 50 programmed baseline + 50 language-model agents |
| Wasteland (Rust-like) | seasons (4 days each), frequent supply drops, random kit, reduced resources (0.75), lethality 1.2. Locks, raiding, explosives and building tiers exist in every preset; here they matter most |
| One-life battle royale | shrinking zone, random kit, small map, last survivor wins (alliances still possible) |
| Offline demo (mock AI) | 25 mock + 15 traditional; no key needed. Not genuine intelligence |

## Making comparisons meaningful

- Reuse the **seed** (Experiments → *Rerun seed*) and keep settings identical between runs.
- Use **fair time** so latency differences between providers do not change how often agents act.
- Mixed-model presets interleave groups across spawn points, but terrain still differs locally. Run several seeds and compare distributions, not single outcomes.
- Use the **traditional AI** group as a baseline, and the **memory** preset to isolate memory.
- Model outputs are not deterministic: identical seeds diverge once the first decision differs. Every decision is recorded so you can inspect what happened.
- Analytics report counts and rates (survival, invalid responses, failed actions, cooperation, conflict, cost, latency). The app deliberately computes no single "intelligence score".
- Interventions are flagged in analytics and history.

## Controlled live-provider test

Before a long run:

1. Add one key to `.env`, restart the server, open **＋ New** and press **Test** next to the model.
2. Create a custom experiment: 5–10 agents, small map, budget $1–2, max days 1.
3. Watch the API chip in the top bar (requests, in-flight, cost). Open an agent's **Decisions** tab and use **Inspect** to read the exact prompt and raw response.
4. Check Analytics → model comparison for the invalid-response rate before scaling up.

## Exports

Experiments → Export, or directly:

- `GET /api/export/<id>.json`: configuration, summary, per-model analytics, agents, groups, agreements, settlements, hourly metrics, the full event log and every decision record (prompts excluded)
- `GET /api/export/<id>/<table>.csv`: `metrics`, `agents`, `events`, `decisions`, `models`

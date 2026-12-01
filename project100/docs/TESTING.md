# Testing

## Automated tests

```bash
npm test
```

`tests/sim.test.ts` covers the guarantees the brief asks for:

| Test | What it proves |
|---|---|
| private memories | context built for agent A never contains agent B's memories or thoughts; retrieved memories all belong to A |
| distant events / unmet names | a death far away is unknown; an unmet person's name is not revealed |
| cannot invent items | gifts of unowned or non-existent items fail; crafting without inputs fails |
| cannot teleport | per-tick displacement ≤ walking speed; position always on passable ground |
| malformed responses | prose, truncated JSON and unknown action types are rejected without throwing; fenced JSON is accepted |
| dead agents | no decisions are scheduled or accepted |
| independent conversations | A's message only *prompts* B; B's reply is B's own decision and appears in B's own context |
| rejection | rejected trade leaves both inventories untouched |
| exchange | accepted trade is atomic and validated |
| broken promises | an unmet tracked obligation becomes `broken`, increments betrayals and lowers trust |
| relationships | a gift to a hungry agent raises gratitude and trust and creates a social memory |
| factions | an agent founds a group, invites another, and a rule passes by the group's own majority vote |
| shared construction | two agents' materials and labour complete one structure; both recorded as contributors |
| save/load | memories survive, the dead stay dead, the tick is restored, history records the death |
| budget | reservations cannot jointly exceed the limit; a zero budget sends no request |
| API downtime | alternating provider errors and garbage responses leave inventories, life and pending flags consistent and release all reservations |
| 100 agents | 400 ticks with 100 agents stay well under the frame budget |

`tests/providers.test.ts` runs each provider against a local fake HTTP endpoint (no real keys, no network). It checks the exact wire format: the Anthropic SDK request has a cached system prompt, JSON-schema output, effort, refusal-fallback beta and no sampling parameters, and the reported usage is parsed. It checks graceful retry without an optional feature a model rejects, classification of 429 as retryable with Retry-After, scrubbing of keys from error text, OpenAI JSON mode and reasoning effort, keyless local servers, and that Gemini sends its key in a header rather than the URL.

The mock provider is used for development and tests and makes no network calls. It is labelled `MOCK` everywhere in the interface and in records (`controller: mock`). It runs the full pipeline (context building, JSON text, parsing, validation, latency, occasional malformed output controlled by `MOCK_INVALID_RATE`).

## Headless runs and benchmark

```bash
npm run headless -- 3 100     # 3 in-world days, 100 agents (traditional + mock), fair time, no UI, no API
npm run bench -- 1440         # one day each at 10/25/50/100 agents
```

Benchmark on the development machine (traditional controllers, medium map, one in-world day):

| Agents | ms/tick avg | worst | tick capacity /s | heap |
|---|---|---|---|---|
| 10 | 0.21 | 6.9 | 4730 | 41 MB |
| 25 | 0.44 | 5.4 | 2249 | 52 MB |
| 50 | 1.13 | 17.2 | 884 | 68 MB |
| 100 | 1.84 | 11.3 | 542 | 76 MB |

1× speed needs 4 ticks/s and 32× needs 128 ticks/s. With language models, throughput is bounded by provider latency, concurrency and rate limits, not by the simulation. Context building takes under 1 ms per agent and averages roughly 1.7k tokens of context plus the ~2.8k-token cached system prompt.

## Live providers

Live calls are never part of `npm test`. Use the **Test** button in the setup screen, then a short controlled run as described in [EXPERIMENTS.md](EXPERIMENTS.md#controlled-live-provider-test).

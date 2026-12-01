# Architecture

## Overview

```
┌────────────────────────── Node.js server (authoritative) ─────────────────────────┐
│                                                                                   │
│  Experiment loop (50 ms timer)                                                    │
│   ├─ Cognition.pump()  ── Layer B: decision scheduler ──► Providers (HTTPS)       │
│   │      builds per-agent context ◄─ Memory, Knowledge, Relationships            │
│   │      validates JSON (zod) ──► Simulation.applyDecision()                      │
│   ├─ Simulation.step()  one tick = one in-world minute                            │
│   │      survival · reflexes · task executor (Layer A) · wildlife · perception    │
│   │      social upkeep · group governance · structures · territory/settlements    │
│   │      every change that matters → WorldEvent (history) + witness memories      │
│   ├─ Persistence (SQLite per experiment, batched every second)                    │
│   └─ Broadcast (WebSocket): frames 5 Hz, stats 2 Hz, events, structures, groups   │
│                                                                                   │
│  REST /api: setup, providers & tests, control, inspector, history, analytics,    │
│             experiments, snapshots, replay frames, exports, interventions         │
└───────────────────────────────────────────────────────────────────────────────────┘
               ▲ WebSocket /ws (observer data only)      ▲ REST
┌──────────────┴──────────────── Browser (spectator) ────┴──────────────────────────┐
│  React dashboard (setup, agent list, inspector, feed, history, analytics, ...)    │
│  Phaser 3 world renderer (procedural pixel art, lighting, weather, overlays)      │
└───────────────────────────────────────────────────────────────────────────────────┘
```

The simulation never depends on rendering. Closing every browser tab leaves the experiment running and saving. The client can reconnect at any time and receives a full state on connection.

**Why one process?** A single Node.js process holds the authoritative world in memory and steps 100 agents in about 2 ms per tick (see `npm run bench`). One shared `Simulation` instance with 100 agent records replaces any need for 100 game instances. Model calls are I/O-bound and run concurrently on the same event loop.

**Architectural adjustments to the brief.** SQLite uses Node's built-in `node:sqlite` (Node ≥ 22.13) rather than a native addon, so installation on Windows needs no compiler toolchain. Art is generated procedurally in code at runtime (no external assets), which keeps licensing simple and lets faction colours tint buildings directly.

## Source layout

```
src/shared/        catalog (terrain, items, recipes, structures, animals), config schema + presets,
                   decision schema + parser, wire protocol, seeded RNG/noise
src/server/
  main.ts          HTTP + WebSocket server, REST API
  experiment.ts    lifecycle, loop, fair-time gating, autosave, interventions, branching
  views.ts         observer-side views and analytics
  sim/             world simulation
    worldgen.ts      seeded island: elevation, rivers, lakes, regions, towns, ruins, roads, bridges, resources, wildlife
    world.ts         terrain, occupancy, structures, spatial hash, line of sight
    pathfinding.ts   A* (8-way, reusable buffers)
    agents.ts        identity: names, appearance, personality, skills, spawning
    simulation.ts    tick orchestration, survival, reflexes, perception, witnesses, relationships, death, save/restore
    actions.ts       Layer A executor: validation + tick-by-tick execution of every action
    social.ts        speech, conversations, proposals, trades, agreements, obligations, betrayal detection
    groups.ts        organisations, governance, proposals, voting, diplomacy, recorded currency
    combat.ts        weapons, hit/damage, bleeding, cover, reflexes
    wildlife.ts      animal behaviour
    territory.ts     territory from occupation; settlement detection
  ai/              cognition
    prompt.ts        static system prompt (rules + action reference, no goals)
    context.ts       per-agent situation report from the agent's own knowledge only
    cognition.ts     scheduler, concurrency, rate limits, retries/backoff, budget, validation, reflection
    traditional.ts   programmed utility-AI baseline (also powers the clearly-labelled mock)
    providers/       anthropic (official SDK), openai-compatible (OpenAI/OpenRouter/local), gemini
    pricing.ts, budget.ts, registry.ts
  memory/memory.ts private memory bank: retrieval, consolidation
  persist/db.ts    SQLite schema, batched writes, snapshots, queries
  analytics/       JSON/CSV export
src/client/        React + Phaser observer
```

## The two intelligence layers

**Layer B (cognitive).** `Cognition.pump()` runs every 50 ms. `Simulation.needsDecision()` marks an agent when it is idle, when its task completed or failed, when an urgent trigger fires (attacked, spoken to, proposal received, critical thirst or hunger, low health), when a trigger listed in its own `reconsiderWhen` occurs, or when the decision interval expires. Candidates are prioritised: threats first, then messages and proposals, then the longest wait. Requests are dispatched within the global concurrency limit and each provider/model's requests-per-minute limit. Each request reserves its worst-case cost first. Retryable failures back off exponentially, honouring `Retry-After`. Repeated failures mark the provider degraded, then down, and the configured policy applies: pause, wait, or switch to the explicitly labelled traditional fallback.

**Layer A (physical).** `beginAction()` validates an action against the world and the agent's knowledge, then turns it into a task. `stepTask()` executes it tick by tick: pathfinding, approaching, timed work, transfers. A failure is described in words and fed back to the agent, which triggers reconsideration. Reflexes cover immediate responses only: combat stance (fight, flee, surrender or hold) while the mind reconsiders, eating or drinking from one's own pack at critical levels, collapsing from exhaustion, waking when attacked. These are documented and minimal.

**Quick actions.** Social and administrative actions (say, respond, vote, eat, equip, group actions, and talk/give/trade when already in range) execute immediately, and the previous physical plan resumes. An agent farming can answer a question and keep farming.

## Time and fairness

One tick is one in-world minute; a day is 1440 ticks (default 6 real minutes at 1×). In **fair time** (lockstep) mode the clock does not advance while any agent is idle and waiting for its decision (or has an urgent trigger pending), so slow models never lose turns to fast ones. In **real-time** mode the world never waits, and waiting agents simply stand idle (shown with "…" above their heads). Raising the speed accelerates the world only as fast as fairness allows.

## Knowledge and memory

- **Perception** runs every 3 ticks per agent (staggered). It updates explored chunks, known resource nodes, water, structures, containers, landmarks, settlements, bodies and people. Vision shrinks at night, in fog and rain, and grows near fire or on a watchtower.
- **Witnessing:** events with a radius are delivered to awake agents in range as "I saw: …", with actor names resolved per witness (an unmet person is "an unfamiliar survivor [agent_045]").
- **Provenance:** places and memories carry `seen` or `told:<agentId>`. Shared locations are stored as unverified. Agents can lie about coordinates.
- **Memory retrieval** scores importance, recency, relevance to nearby people and current goals, and boosts commitments and reflections. Retrieval is keyed by the requesting agent's id only.
- **Consolidation** marks older, low-importance episodic memories as consolidated and writes a summary. The originals stay in SQLite, flagged.
- **Reflection** (full-memory LLM agents, once per night) produces the agent's own beliefs, self-image, long-term goal and impressions of others. These may be wrong. The authoritative event log is separate.

## Persistence

Each experiment has `data/experiments/<id>/sim.db`:

| Table | Content |
|---|---|
| `meta` | configuration, timestamps, branch origin, end reason |
| `snapshots` | gzipped full simulation state (initial, autosave every N minutes, manual, final, shutdown), including RNG state, budget spent and cognition stats |
| `events` + `event_actors` | the authoritative history |
| `memories` | every private memory (append-only; consolidation sets a flag) |
| `decisions` | every cognitive request: controller, provider, requested and served model, status, latency, tokens, cost, triggers, compressed prompt, raw response, parsed decision, error |
| `messages` | every spoken line with speaker, addressee and hearers |
| `frames` | compressed agent positions every 5 ticks (plus structures hourly) for replay |
| `metrics` | hourly analytics rows |

Loading resumes from the latest snapshot: the dead stay dead, and memories are reloaded up to the snapshot tick. Loading an older snapshot copies the database into a **new branch** and truncates it there, so the original timeline is never overwritten. Replays read `frames` and `events` only and make no API calls. Language-model outputs are not reproducible, so the recorded decisions are the source of truth for inspecting what happened.

## Security of keys

Keys are read from `process.env` inside provider classes only. They are not part of the experiment configuration and never pass through the WebSocket, REST responses, prompts, logs, decision records or exports. Provider error messages pass through `scrubSecrets()` before they are stored or shown. The server binds to `127.0.0.1` by default.

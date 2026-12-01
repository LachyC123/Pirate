# Project 100: Autonomous AI Civilization Experiment

A locally hosted, top-down 2D survival world in which up to 100 autonomous agents, each driven by a real language model through your own API key, try to survive, talk, trade, organise, build, govern, fight and remember. You are the observer.

Nothing is scripted. The world supplies terrain, resources, a Rust-like tech tree (209 items, from rocks, slings and bone clubs to assault rifles, flamethrowers and rocket launchers, all crafted from mined, smelted and salvaged resources), needs, physical actions and social mechanics (proposals, agreements, groups, votes, recorded currency). Each agent's language model decides what to do with them. If a civilization emerges, the agents chose to build it.

![A ruined town during an offline demo run](docs/screens/world-town.png)

| | |
|---|---|
| ![Inspector](docs/screens/inspector.png) | ![Settlements and organisations](docs/screens/settlement.png) |
| ![Experiment setup](docs/screens/setup.png) | ![Analytics](docs/screens/analytics.png) |

*Screenshots are from the offline demo (mock + traditional AI), not language-model runs.*

---

## Quick start

**New here? Follow [docs/SETUP.md](docs/SETUP.md): step-by-step for your PC or for a cloud server you watch from your phone.**

### Easiest (Windows): one file

1. Get **`Project100.exe`**: download it from the repository's **Releases** page if one has been published, or build it with `npm run build:exe` (it appears in `dist-app/`).
2. Double-click it. If Windows says "Windows protected your PC", click **More info → Run anyway** (the app is not signed with a paid certificate).
3. Your browser opens at **http://localhost:8100**. Keep the black window open while it runs; closing it saves and stops the simulation.
4. On the setup screen, paste an API key under **1 · Connect an AI**, press **Test** next to a model, and press **Begin** — or pick **Offline demo (mock AI)** to try it free with no key.

Settings, keys and experiments are stored in `%LOCALAPPDATA%\Project100` (shown on the setup screen). No installation, no Node.js needed.

### Watch on your phone

On the setup or Experiments page, click **Allow phones on my Wi-Fi to watch**, then open the address it shows on your phone (same Wi-Fi). The interface switches to a phone layout: full-screen map, pinch to zoom, tap a survivor, and People / Events / Groups / Layers tabs. Windows may ask about the firewall: allow **Private networks**. There is no password, so turn it off on public Wi-Fi; keys can never be viewed or changed from another device.

### Run it in the cloud and watch from your phone

Host it on a small cloud server (Render, Railway or any Docker host) with a password. It only runs while someone has the page open, saves when the last viewer leaves, and continues where you left off. Step-by-step guide: [docs/CLOUD.md](docs/CLOUD.md).

### From source (any OS)

Requires [Node.js](https://nodejs.org/) **22.13 or newer**.

```bash
cd project100
npm install
npm start                   # builds the observer UI, starts the server at http://localhost:8100
```

**Windows:** double-click `start.bat`. **Development:** `npm run dev`, then open http://localhost:5173. **Build the single-file app yourself:** `npm run build:exe` (Windows) or `npm run build:exe:linux`; output in `dist-app/`.

Keys can be pasted on the setup screen or put in `.env` (see `.env.example`).

### No API key yet?

Choose the **Offline demo (mock AI)** preset. It runs 25 agents on the deterministic **mock provider** and 15 on the **traditional (programmed) AI** baseline. Both are labelled everywhere in the interface (`MOCK`, `TRAD`) and are never presented as language-model intelligence.

---

## API providers

Paste keys on the setup screen (from the computer running the app), or put them in `.env` (see `.env.example`). Either way they are stored only on that computer:

| Provider | Variable | Notes |
|---|---|---|
| Anthropic Claude | `ANTHROPIC_API_KEY` | Official SDK, cached system prompt, schema-constrained output, effort control, server-side refusal fallback (the model that actually served each request is recorded) |
| OpenAI | `OPENAI_API_KEY` | Chat Completions, JSON mode, reasoning effort for reasoning models |
| Google Gemini | `GEMINI_API_KEY` | Generative Language API, JSON response mode; key sent in a header |
| OpenRouter | `OPENROUTER_API_KEY` | Any model OpenRouter offers |
| Local models | `LOCAL_LLM_BASE_URL`, `LOCAL_LLM_MODELS` | Any OpenAI-compatible server: Ollama (`http://localhost:11434/v1`), LM Studio, llama.cpp, vLLM |

In the setup screen each provider shows whether it is configured, and every model group has a **Test** button that makes a tiny real request before you commit. Keys are never sent to the browser or written into prompts, logs, exports or experiment databases. Errors are scrubbed of anything resembling a key.

**Costs.** Each decision sends roughly 3k tokens of static rules (cached where the provider supports it) plus 1.5–3k tokens of personal context, and receives a few hundred tokens. The setup screen shows a rough per-day estimate. A hard spending limit is enforced with **reservations**: every request reserves its worst-case cost before it is sent, so concurrent requests cannot jointly exceed the limit. Recorded cost uses actual token usage and the rates in `config/pricing.json` (edit them to match your price list). Your provider's invoice is authoritative; the app's figure is an estimate (see *Known limitations*). **Start with a short, small run** (for example 10 agents for one in-world day) before a long 100-agent experiment.

---

## What you are watching

- **Two-layer minds.** The language model (Layer B) chooses goals, priorities, who to approach, what to say, whether to trust, trade, share, join, betray, fight, flee or surrender. A deterministic physical layer (Layer A) carries those decisions out: pathfinding, walking, chopping, building, aiming, inventory transfers, and immediate reflexes while the model is thinking.
- **Limited knowledge.** Agents know only what they have seen, been told, or remember. Names are learned by hearing someone speak. Information from others is marked unverified and may be a lie. Agents never see each other's memories, thoughts or prompts.
- **Private memory.** Working, episodic, semantic, social, commitment and reflection memories, retrieved by relevance. Old trivia is condensed, but originals are never deleted. Full-memory agents reflect each night and form their own (possibly mistaken) beliefs.
- **Real communication.** Every line of dialogue is a separate decision by the speaking agent, delivered physically to everyone within earshot. Agents can ignore, refuse, walk away, lie or reply.
- **Commitments without enforcement.** Trades are validated and atomic. Agreements can carry tracked obligations (deliveries, payments, non-aggression), so keeping or breaking a promise is measurable, but nothing forces compliance.
- **Self-governing groups.** Agents found organisations with their own decision rule (leader, majority or consensus) and admission policy, then propose rules, leaders, roles, expulsions, diplomatic stances and recorded currencies. Leaders have no magic power.
- **A physical world.** Procedurally generated island with rivers, lakes, forests, cliffs, roads, bridges and ruined towns (hospitals, warehouses, works, police stations, farms). Agents build campfires, tents, houses, storehouses, farms, workshops, wells, walls, gates, watchtowers, medical tents, meeting circles, graves and banners, and settlements form where they cluster.
- **Survival and death.** Hunger, thirst, energy, cold nights, bleeding, illness, wildlife, combat with melee and ranged weapons, ammunition and cover. One life each: no respawns.

## The observer interface

- **World view:** zoom, pan, click to inspect, double-click (or `F`) to follow. Day/night lighting with campfire glow, weather, speech bubbles, and thought bubbles for the selected agent.
- **Overlays:** territory (derived from real occupation), population, resources, settlements, combat, trade routes, destinations, recent deaths, construction, danger, the selected agent's perception (what it has explored), name labels.
- **Inspector:** portrait, model, controller label, needs, inventory, skills, personality, emotion, latest generated thought, goals, beliefs, relationships, private memories, conversations, personal timeline, and an audit trail of every decision including the exact situation report sent to the model.
- **Event feed, History archive** (search and filter by person, faction or category), **Analytics** (model comparison, population, needs, social, conflict, organisation, inequality, spend), **Experiments** (load, snapshots, branches, rerun a seed, export JSON/CSV, replay).
- **Play styles & drama:** locks, raids, explosives and building tiers; optional seasons and supply drops; observer-only play-style labels (⚔ Killer, 🗡 Raider, 💰 Trader, ⚕ Medic, 🏰 Builder, 🌾 Farmer, 🕊 Peacemaker, 🧭 Scavenger, 🌲 Hermit); a kill feed; and a 🎬 auto-director camera.
- **Sandbox mode** (opt-in at setup): observer interventions such as shortages, supply caches, disease, earthquakes, storms and wolves. Every intervention is recorded in history and analytics.

## Presets

Standard civilization · Extreme scarcity · **Wasteland (Rust-like: seasons, supply drops, raiding)** · AI model competition (4 × 25 on different providers) · Identical minds · Memory experiment (full / one-day / none) · Traditional AI versus LLM · One-life battle royale (shrinking zone) · Offline demo (mock AI).

## Commands

| Command | Purpose |
|---|---|
| `npm start` | Build the UI and run the server (single command) |
| `npm run dev` | Server with auto-restart + Vite dev server on :5173 |
| `npm test` | Automated test suite (vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run headless -- [days] [agents]` | Run a world with no UI and no API calls |
| `npm run bench -- [ticks]` | Scaling benchmark for 10/25/50/100 agents |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): systems, data flow, persistence, scheduling
- [docs/CLOUD.md](docs/CLOUD.md): hosting on a cloud server with a password, run-only-while-watched and automatic resume
- [docs/ITEMS.md](docs/ITEMS.md): every item, weapon, armour, tool and recipe, the resource chain and the four technology tiers
- [docs/DECISION_SCHEMA.md](docs/DECISION_SCHEMA.md): the structured decision every mind returns, and every action
- [docs/EXPERIMENTS.md](docs/EXPERIMENTS.md): configuration reference, presets, running comparable experiments
- [docs/TESTING.md](docs/TESTING.md): tests, benchmarks, controlled live-provider tests
- [docs/FEATURES.md](docs/FEATURES.md): implemented features and known limitations
- [docs/ASSETS.md](docs/ASSETS.md): asset attribution
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): development passes and how to extend the project

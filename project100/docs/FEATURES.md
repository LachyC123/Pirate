# Features and known limitations

## Implemented

**World**
- Seeded procedural island (three sizes) with percentile-normalised terrain: deep sea, coastal shallows, beaches, grassland, forest, dirt, rocky hills, impassable cliffs; rivers carved down valleys with fords; freshwater lakes; salt sea vs fresh water distinction; named regions.
- Ruined towns with streets, houses and special buildings (hospital, warehouse, works, police station, general store), farmsteads with overgrown fields, roads between towns (spanning tree), bridges where roads cross rivers, broken walls and doors.
- Finite loot in ruin containers by building type; regenerating berries, herbs, wheat, timber, fish stocks and animals; finite stone, ore and scrap. Strategic differences between regions (ore near the cliffs, scrap at the works, medicine at hospitals, farmland near farmsteads).
- Day/night cycle, weather (clear, cloudy, rain, storm, fog) affecting vision, cold and fire.
- Wildlife: rabbits, deer, boars that fight back, wolves that stalk at night and avoid campfires.

**Agents**
- Up to 100 agents with unique names, appearance, background, 14 personality traits (random, moderate or identical), 10 skills that improve with practice.
- Needs: health, satiety, hydration, energy, cold exposure, bleeding, illness (food poisoning, contagious outbreaks), exhaustion collapse. One life; bodies remain for three days and can be looted or buried.
- Inventory with weight limit (40), equipment slots (weapon, body armour, head armour), 209 item types and 169 recipes across four technology tiers (primitive, salvage, gunsmith, military) and six stations (anywhere, campfire, furnace, workshop, advanced workshop, engineering bench), recorded currencies. See [ITEMS.md](ITEMS.md).

**Intelligence**
- Language-model control of all strategy through a strict structured decision (action + up to four queued actions, goals, emotion, combat stance, relationship interpretations, notes to self, reconsideration triggers).
- Providers: Anthropic Claude (official SDK, prompt caching, effort, refusal fallback with served-model recording), OpenAI, Gemini, OpenRouter, local OpenAI-compatible servers. Per-group model selection, connectivity test, live provider health.
- Scheduler with priorities, concurrency, per-model rate limits, timeouts, exponential backoff, Retry-After, degraded/down detection and configurable pause / wait / labelled fallback. Budget with reservations and recorded costs from actual usage. Fair-time (lockstep) and real-time modes.
- Traditional utility-AI baseline and deterministic mock provider, both labelled throughout.
- Personalised context from the agent's own knowledge only: identity, condition, surroundings, known places with provenance, relationships, group, proposals, agreements, conversation, relevant memories, recent results.
- Physical execution layer for every action with world validation and natural-language failure feedback.

**Memory and knowledge**
- Private memory: working (recent results), episodic, semantic, social, commitments, notes, reflections, summaries. Relevance retrieval; consolidation that never deletes originals; one-day and no-memory profiles for experiments; nightly LLM reflection producing the agent's own beliefs.
- Realistic sight: forest, trees and bushes hide people; keeping still and the `hide` action hide them much better, while walking, working and fighting give them away; walls, rocks, cliffs and trees block line of sight; a torch, lantern or campfire at night is visible from far off; high rocky ground sees further. Agents hear footsteps, work, voices and fighting they cannot see. An attacker the target cannot see hits more often and harder, the victim does not learn who it was, and their reflex is to flee rather than fight back blind. Hidden survivors are drawn faded with a 🌿 for the observer.
- Perception-limited knowledge: explored map, known resources, water, structures, people (names learned by hearing them speak), bodies, settlements; rumours and shared locations marked unverified; witnesses see events from their own perspective.

**Society**
- Physical speech heard by everyone nearby, conversations, overhearing, walking away, ending conversations.
- Gifts, trades (atomic, validated), payments in recorded currency, agreements with tracked obligations (deliveries, payments, non-aggression) and automatic detection of kept and broken promises.
- Nine relationship dimensions updated by events (modulated by personality) and by each agent's own interpretations.
- Organisations: founding, invitations, join requests, admission policies, decision rules (leader / majority / consensus), proposals and votes (rules, repeal, leader, expulsion, admission, roles, decision rule, admission policy, purpose, rename, diplomatic relations, issuing and granting currency, dissolution), treasuries.
- Theft from people (contested, may be noticed) and from storage (owners discover missing items later; witnesses see it). Laws never make actions impossible.
- Construction of 17 structure types with shared contributions and labour, wall/fence lines, gates that only owners and allies pass, watchtowers (vision and alerts), medical tents (better treatment and rest), meeting circles (speech carries further), graves with inscriptions, banners naming settlements. Farming with growth over days. Campfire fuel.
- Combat: melee and ranged weapons, ammunition, cover via line of sight, armour, hit chance from skill, bleeding, surrender, reflex stances, attacking structures, betrayal detection for allied/truce groups.
- Settlements detected from real clusters; territory derived from structures and presence.

**Observer**
- Phaser world view with procedural pixel art, directional and action animations, held tools and weapons, faction markers, leader crowns, status icons, speech and thought bubbles, day/night lighting with campfire glow, rain, storms, fog, water glints, combat effects, camera follow, minimap.
- 12 overlays, including the selected agent's perception.
- Agent list with filters (independent, faction members, leaders, injured, fighting, talking, building, thinking, dead, by model), full inspector, decision audit with exact prompts and raw responses.
- Event feed, searchable history archive by person/faction/category, analytics (model comparison, time series, causes of death, production and consumption, inequality, spend, provider health), JSON/CSV exports.
- Save (manual, autosave, shutdown), load, snapshots, branches from older snapshots, rerun a seed, end experiment, replay from recorded frames without API calls.
- Sandbox interventions (shortages, supply caches, disease, earthquakes, storms, wolves, resource removal, arming survivors with salvage or military gear) recorded in history and analytics. Optional synthesised sound.
- Character sheet for every survivor: vitals, loadout (weapon with live ammo count, body and head armour, shield, pack, attachments), derived protection, warmth, speed, sight and carry weight, an inventory grid by category with item tooltips (what it does, tier, how it is made), and a record of kills, damage, raids, crafting, gathering, treatment, trades and more.
- Hover card on the map (who, mood, action, vitals, gear), optional health bars over heads, keyboard shortcuts (Space pause, `,` `.` cycle survivors, `H` health bars, `L` labels, `?` help), and view settings: text size, high contrast, colour-blind-friendly colours, reduced motion.
- Phone layout (full-screen map, pinch zoom, tap to select, bottom tabs and slide-up panels) and a one-click switch to let phones on the same Wi-Fi watch.

**Items, weapons and the resource chain**
- Rust-like progression: metal, sulfur and high-grade ore mined with tiered tools and smelted in a furnace; charcoal + sulfur → gunpowder → ammunition and explosives; bone, fat and leather from animals; salvaged components (pipes, springs, gears, gun frames, electronics).
- Weapons from rocks and bone clubs through crossbows, pipe guns and molotovs to revolvers, hunting rifles and grenades, up to SMGs, assault rifles, pump shotguns, sniper rifles, rocket launchers and demolition charges, each with damage, range, rate of fire and ammunition. Shotgun spread, automatic-fire inaccuracy and armour-piercing are modelled.
- Body and head armour that combine, with weight-based slowdown and warmth (winter coats); medkits and syringes; torches (light, deter wolves), binoculars (sight).
- Ammunition families with variants (bone, fire and high-velocity arrows; handmade and slug shells; high-velocity and incendiary pistol rounds; incendiary and explosive rifle rounds): the best carried round is fired automatically. Attachments (scope, laser sight, silencer), carried shields, backpacks, water jugs, sleeping bags, lockpicks (silent break-ins), camouflage (ghillie suit), night-vision goggles, gas masks and hazmat suits (illness protection), smoke grenades (block sight and aim) and flares (light an area), flamethrowers and grenade launchers, hot food and drink that warm, coffee and medicine that restore energy.
- Devices: furnace, rain collector, hidden spike traps (invisible to outsiders) and auto-turrets that shoot anyone who is not the owner's side.
- The traditional baseline also climbs the ladder (stone tools → furnace → metal → workshop → metal tools and armour), so it remains a meaningful comparison.

**Play styles and world events**
- Locks for houses, storehouses, chests and gates; breaking in by force (noisy, alerts owners), satchel charges (craftable or found), destroying structures to spill their contents. Raids are counted.
- Building tiers: wood → stone → metal for houses, storage, walls, gates, watchtowers, workshops, shelters and fences (×2.5 and ×5 durability, tougher locks).
- Seasons (optional): faster regrowth in spring, thirst in summer, slow growth in autumn, near-zero regrowth and deadly nights in winter; crops pause in winter.
- Supply drops (optional): crates of valuable gear with a red smoke column; agents only learn of a drop if they see the plane and smoke.
- Observer-only play-style labels computed from behaviour (killer, raider, trader, medic, builder, farmer, peacemaker, scavenger, hermit), shown in the list, inspector and model comparison. Never shown to agents.
- Kill feed for deaths, fights, raids, explosions, thefts, drops and politics; auto-director camera that cuts to the most interesting action.
- Wasteland (Rust-like) preset. Nobody is told which play style to choose.

**Monuments and progression (new worlds; on by default, switch off in setup)**
- Walled monuments placed away from towns: scrapyards (scrap heaps, barrels, toolboxes, a recycler; unguarded), radio stations (tech crates, a recycler, one guard turret inside the building) and military outposts (guns, ammunition, armour and explosives; three guard turrets). Small maps get three, medium five, large eight. Names show on the map with the "Settlements & places" layer.
- Monument crates refill 6–12 hours after being emptied; town ruins refill after about two days. Rock, ore and scrap heaps slowly grow back.
- Recyclers turn scrap into metal, high-grade metal, springs, gears, pipes, sheet metal and electronics, so monuments are the main route to the advanced workshop, guns and the engineering bench.
- Guard turrets only fire at people inside their compound, fire more slowly than a built turret, can be destroyed, and come back online about half a day later.
- Everyone starts having heard rumours of the nearest monument and one other.
- The traditional AI now: makes trips to monuments when it needs parts (dropping off bulky materials at home first), loots crates and recycles scrap, avoids guarded compounds until it has armour and a real weapon, shoots back at turrets or retreats, builds toward the advanced workshop and guns, reinforces the storage holding its things, and, if aggressive or at war, builds up satchel charges and raids other people's stores (blowing a gate or wall first if one is in the way, then picking up the spilled loot). Raids are announced in the event feed when they set out.
- Worlds created before monuments existed keep their exact map; they still get refilling ruins, regrowing ore and the new AI behaviour.

**Endgame (optional)**
- Any preset can get a finale: normal play for N days, then a closing safe zone announced a day in advance, shown on the map with a countdown in the top bar, until one person or one group is left. Agents are told where it is and whether they are inside; nobody is told how to play it.

**Packaging**
- Single-file Windows app (`Project100.exe`, built with Node's single-executable support around the official, checksum-verified Node.js runtime) with the UI embedded; settings in `%LOCALAPPDATA%\\Project100`; opens the browser automatically; detects an already-running copy.
- API keys entered in the browser are saved to the local settings file. Only the computer running the app can enter or change them; other devices can watch and use the controls.

## Known limitations

- **Live providers were not exercised during development.** The development environment had no API keys. The Anthropic integration uses the official SDK with documented parameters, and all providers degrade gracefully (optional features such as schema output, effort or fallbacks are dropped automatically if a model rejects them). Run the connectivity test and a short controlled run first.
- **Cost figures are estimates.** They use reported token usage and the editable rates in `config/pricing.json`. Thinking/reasoning tokens are billed as output; cache pricing, rounding, regional or batch pricing and price changes can differ from your invoice. Reservations make the hard limit conservative, so the app may stop slightly below it.
- **Decisions are not reproducible.** Identical seeds diverge as soon as model outputs differ. Recorded decisions and replay frames are the audit trail.
- **Traditional baseline is simple.** It is a transparent utility AI, deliberately not tuned to rival language models, and is also used (labelled) as the fallback and inside the mock provider.
- **Pathfinding uses true terrain.** When an agent travels to coordinates it has not seen, the physical layer routes around obstacles the agent has never observed. Knowledge of resources, places and people is still strictly limited.
- **Not implemented:** carrying injured people, imprisonment (exile is possible by expulsion; restraint is not), explicit territory negotiation mechanics beyond banners, agreements and diplomatic stances, multiple simultaneous group memberships (alliances between groups serve as federations), physical collisions between agents (only light separation).
- **Roles are labels.** Assigned roles carry no mechanical permissions; how much they matter is up to the agents.
- **Replay** shows agent positions, structure states (hourly) and events, but not animals, speech bubbles or resource depletion over time.
- **Temperature** is modelled as night and storm exposure mitigated by fire, shelter and warm clothing, plus optional seasons.
- **Memory retrieval** is lexical and relational (no embeddings), to avoid extra API costs.
- **One experiment runs at a time** per server. The server has no authentication and binds to localhost by default; enabling phone viewing exposes it (without keys) to the local network.
- **The Windows executable is unsigned**, so Windows SmartScreen warns on first launch and some antivirus tools may be cautious. It was built and inspected on Linux and the identical Linux build was run end to end, but it has not been launched on real Windows by the developer.
- **Prompt caching** is explicit for Claude. OpenAI and Gemini rely on their automatic caching where available.

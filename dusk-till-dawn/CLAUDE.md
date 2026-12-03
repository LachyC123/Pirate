# Dusk Till Dawn: project brief for Claude

You are building **Dusk Till Dawn**, a top-down pixel-art co-op survival and base-defence game, in **Unity** with **TopDown Engine** (More Mountains) and its bundled **Feel** feedbacks, for two brothers to play together on one PC. This file is the complete brief. Read all of it before doing anything, then work through **Section 12 (build order)**, one milestone at a time.

The full design document, with longer catalogues, is a Claude Doc:
https://claude.ai/artifact/1AzYgQQacKJpbHfjCPqrjH
If you have the Claude Docs tools, read it; where it has more detail than this file, it wins. Everything you need to start is in this file.

---

## 0. How to work

- **Explain simply.** The brothers are learning Unity as they go. Say what you're about to do and why in plain words.
- **Ask before anything hard to undo:** deleting files, upgrading packages or Unity, rewriting a working system, spending ElevenLabs credits on more than about 20 sounds at once.
- **When a step needs the brothers** (signing in, purchases, clicking Import in Package Manager, plugging in controllers, playtesting), say exactly what to click and wait.
- **Commit after every working step** with a clear message. Push to the private GitHub repository once it exists.
- **Never commit secrets** (API keys, `.env`). Keys go in environment variables or Unity's local settings, never in the repo or a build.
- **Original content only.** Names, enemies, items, art and sounds are our own; never copy another game's.
- **Prove it works.** After each feature: enter Play mode through the Unity MCP, check the Console for errors, take a screenshot of the Game view, and look at it. Don't call something done that you haven't seen running.

---

## 1. The game in one page

- **Pitch:** two survivors on a strange, overgrown island. By day you split up to explore ruins, gather, rescue people and craft. At dusk you regroup at your generator and through the night hold off waves of mutants, raiders, machines and supernatural things until the sun comes up. Survive 20 nights, then push on in endless mode.
- **Setting and tone:** weird post-apocalypse, eerie but fun. Creepy nights with glowing eyes, but bright punchy combat and some humour in the enemy design. Nights are dim and blue-shifted but **always fully visible**.
- **Pillars:**
  1. Every hit feels great: punchy, readable, with numbers and pop-ups (Section 4).
  2. Two plans, one base: by day you prepare; at night the plan is tested.
  3. A world worth leaving the base for: alive, animated, full of lures and secrets.
  4. Crazy variety, polished pieces: lots of content, every piece handmade and readable.
  5. Every run is different: new island, classes, cards, item rolls and base spot.
- **Players:** 1 or 2, local, with a dynamic split screen. Scales to player count. Friendly fire always off.
- **Release:** just for the two of them. No store work needed.

## 2. Decisions (do not change without asking)

| Topic | Decision |
| --- | --- |
| Engine | Unity 6 LTS, 2D URP, TopDown Engine + Feel + Inventory Engine (all included with TopDown Engine) |
| Loop | 6-minute day, 4-minute night; one cycle is 10 minutes |
| Run | 20 nights; bosses on nights 5, 10, 15; final boss on 20; endless mode after |
| Map | New procedural island each run, about 500 × 500 tiles (2 minutes to cross at 4.5 tiles/s); 4 biomes |
| Base | Players place the generator anywhere on day 1; it can't move after night 1 |
| Base core | Generator: powers defences, sets build radius, run ends if destroyed |
| Pathing | Enemies take an open path if there is one, otherwise break the weakest wall |
| Waves | From nests; directions and enemy types forecast at dusk; clearing a nest by day removes it for 2 nights |
| Combat | Twin-stick aiming; very punchy feedback (Section 4) |
| Enemies | 60 handmade enemies in 4 families; 10 visible elite modifiers from night 10; a boss every 5 nights |
| Classes | 8: Soldier, Engineer, Scavenger, Medic (start), Pyro, Hunter, Mystic, Brawler (unlock) |
| Gear | Low, medium, high tiers by workbench level; blueprints from exploring; random perks by rarity |
| Ammo and wear | Ammo is crafted; weapons never break |
| Upgrades | Each player picks 1 of 3 cards at every dawn |
| Survival | Hunger only; cooked food gives buffs |
| Inventory | Limited backpack, dropped as a bag when downed; shared stash at base |
| Downed | Crawl, partner revives (3 s, Medic 1.5 s); 40 s unrevived = out until dawn; run ends if both are out or the generator falls |
| Night building | Allowed: 3× slower and +50% cost; repairs 2× slower |
| Night outside | Allowed; night-only loot rewards it |
| Survivors | Rescued people with traits; they work, defend, repair, gather, and can die |
| Between runs | New items in the loot pool, classes and perks, starting bonuses, cosmetics, trophy room |
| Difficulty | Easy, Normal, Hard plus unlockable run modifiers |
| Saving | Auto-save each dawn |
| Art | Drawn by code (Project 100 style) plus hand polish on heroes and bosses |
| Sound | Sound effects generated with ElevenLabs (Section 10) |

## 3. Core loop and systems

### 3.1 The cycle (10 real minutes)
1. **Dawn (0:00–0:20):** remaining enemies burn up; "Night survived" tally; each player picks 1 of 3 cards; auto-save.
2. **Morning (0:20–2:30):** split up; gather, explore, rescue, chase lures.
3. **Afternoon (2:30–5:00):** return; craft, build, upgrade, load turrets, cook, assign survivors.
4. **Dusk (5:00–6:00):** orange sky; wave forecast (arrows from each nest with enemy icons; skull on boss nights).
5. **Night (6:00–10:00):** 3–5 waves on a timer with 20–40 s gaps; the last is biggest; night-only loot appears outside.
Pause menu pauses for both. Both players at base and ready can vote to skip to dusk.

### 3.2 Escalation (Normal, 2 players)
| Nights | Nests | Enemies per night | New |
| --- | --- | --- | --- |
| 1–2 | 1 | 20–40 | Low-tier mutants |
| 3–4 | 2 | 40–70 | Raiders, first ranged enemies |
| 5 | Boss | Boss + wave | Rare blueprint drop |
| 6–9 | 2–3 | 60–90 | Medium tier, machines, turret-targeting enemies |
| 10 | Boss | — | Elites start: 1 in 20 |
| 11–14 | 3 | 80–120 | Supernatural: phasing, fliers, burrowers |
| 15 | Boss | — | Elites 1 in 10 |
| 16–19 | 3–4 | 100–150 | High tier; mixed families; elites with 2 modifiers |
| 20 | Final boss | — | Win |
| Endless | +8% per night | — | Boss every 3 nights |

Solo: waves 60% size, enemy health 85%. Easy 75%/75%; Hard 125% health and damage, 120% waves, elites from night 6.
Run modifiers (unlockable): Blood Moon, No Turrets, Glass Cannon, Long Nights, Swarm, Scarcity.

### 3.3 Co-op camera
- Merged camera at the midpoint, zooming out up to 25%; at night with both inside the base, up to 40% to show the whole base.
- Split above 70% of screen width apart, merge below 55% (no flicker). The split line is perpendicular to the line between players. At the moment of splitting both cameras start where the single camera was.
- Implementation: two cameras rendering to render textures, composited by a shader along the moving line, 2 px divider. Plain left/right split as a settings option.
- Partner arrow at the edge of each half with their health; pulses red when downed.

### 3.4 Controls
| Action | Controller | Keyboard and mouse |
| --- | --- | --- |
| Move / aim | Left stick / right stick | WASD / mouse |
| Fire / alt fire | RT / LT | Left / right click |
| Dodge roll | RB | Space |
| Class ability | LB | Q |
| Reload | X | R |
| Interact, revive | A | E |
| Throwable | B | G |
| Swap weapon (2 + sidearm) | Y | Wheel, 1–3 |
| Build menu / inventory | D-pad down / up | B / Tab |
| Ping / map / pause | RS click / View / Menu | Middle click / M / Esc |
Light aim assist on controllers, never through walls. Everything rebindable.

### 3.5 Base, generator and power
| Generator level | Build radius | Power | Health | Upgrade cost |
| --- | --- | --- | --- | --- |
| 1 | 8 tiles | 10 | 1,000 | start |
| 2 | 11 | 20 | 1,800 | scrap, copper wire |
| 3 | 14 | 35 | 3,000 | steel, circuit boards |
| 4 | 17 | 55 | 4,500 | alloy, power cells |
| 5 | 20 | 80 | 6,500 | void crystal, boss core |
Powered defences use power (floodlight 1, gun turret 3, tesla coil 6, rail turret 8). Batteries and solar add power. Mechanical defences need none.
Build on a 16 px grid inside the radius; ghost preview green/red with cost and power; walls auto-connect; pick up within 10 s for a full refund. Build-mode shows flow arrows of each nest's route.

### 3.6 Gear
- **Tiers:** Low = Workbench I (wood, stone, scrap, cloth, bone). Medium = Workbench II (steel, copper wire, gunpowder, circuit boards). High = Workbench III (alloy, power cells, void crystal, boss cores).
- **Blueprints:** basics unlock with the bench; special items need found blueprints (sites, dungeons, nests, bosses, traders). Shared between players.
- **Rarities:** Common (white, 0 perks), Uncommon (green, 1), Rare (blue, 2, short beam), Epic (purple, 3, beam + sound), Legendary (orange, 3 + unique, beam + slow-motion). Crafted items are common/uncommon; raise rarity at the bench with rare materials.
- **Loadout:** 2 main weapons, a sidearm, a throwable; armour slots head, body, trinket.
- **Ammo types:** arrows, bolts, light, shells, heavy, explosive, fuel, energy cells, scrap (junk launcher). Ammo turrets feed from ammo crates within 3 tiles.

### 3.7 Cards, survivors, hunger, meta
- **Cards** at dawn, 1 of 3 per player, from at least two kinds: Personal, Weapon, Class (own class only), Base (shared), Team (co-op only). Low/medium/high tiers by night (high from night 12). Synergies unlock stronger cards. Reroll for scrap (Scavenger: 1 free).
- **Survivors:** name, look, 1–2 traits; jobs Crafter, Cook, Defender, Repairer, Gatherer; can be wounded and die (grave at base); 2 per generator level.
- **Hunger:** full = health regen and stamina; empty = no regen, slower dodge. Cooked meals give a buff until the next dusk/dawn.
- **Between runs:** a hub camp; Embers currency from nights, bosses, nests, survivors; unlocks: items into the loot pool (challenges), classes, class perk trees (6 each), small starting bonuses, cosmetics and trophy room.

## 4. Combat feel (top priority)

Every event below is a Feel player (`MMF_Player`) of stacked feedbacks on the weapon, the enemy's Health, or the player. Build these in M1 before anything else and tune until shooting one enemy is fun.

| Event | Feedback |
| --- | --- |
| Fire | Muzzle flash, recoil sprite kick + 1–2 px camera nudge, ejected casings that bounce and persist (pooled), pitch-randomised sound |
| Hit | 1-frame white flash, squash, knockback, spark/goo spray in family colour, meaty sound, damage number |
| Heavy hit | + 40–60 ms hit-stop on attacker and target only, stronger knockback, short shake on that player's camera, rumble |
| Crit | Big yellow number with "CRIT", pop and shake, sharper sound, star burst |
| Weak spot | Orange number, ping sound, the weak spot glints |
| Kill | Death animation, pixel-chunk burst, loot pops and bounces, kill sound pitch rising with combo |
| Multi-kill | Pop-up text: Double, Triple, Rampage (5+), Massacre (10+) |
| Elite kill | 0.25 s slow-mo, white flash, "ELITE DOWN" banner, rare loot with a coloured beam |
| Boss phase | Roar, screen tint, arena hazards, music shift |
| Boss kill | 1 s freeze, slow-mo zoom, loot fountain, "NIGHT SURVIVED" fanfare |
| Player hurt | Red edge flash on that half, camera kick away from the hit, health bar shake, rumble |
| Perfect dodge | 0.3 s slow-mo, blue after-image, "PERFECT", next shot crits |
| Perfect reload | Press reload again in the sweet spot: "PERFECT", faster reload, +20% damage for the magazine |
| Turret kill | Small tally over the turret; turrets level up with kills (to 3) |

- **Damage numbers** (Feel's floating text spawner): white normal, yellow crit, orange weak spot, blue shield, purple status, green heal. Size scales with damage. Hits on one enemy within 0.3 s merge into one ticking number. Arc upwards with random spread. Tint with the player's colour. Cap 60 on screen.
- **Addictive layer:** combo meter (kills within 2 s chain; bonus scrap at 10/25/50), magnet loot with rising pickup pitch, rarity beams, dawn results screen with awards, blueprint reveal banner.
- **Readability:** every enemy attack has a wind-up (flash, glow or ground marker); flinch on hit, stagger on heavy hits; health bars only on damaged enemies; elites outlined in their modifier colour.
- **Split screen:** hit-stop and slow-mo affect only the objects involved (pause their animators/rigidbodies), **never `Time.timeScale` globally**, except elite/boss slow-mo when the cameras are merged.
- **Settings:** per-player sliders for shake, flashes, hit-stop, slow-mo; numbers on/off/totals; colour-blind palettes.

## 5. The living world (day)

The island must never feel dead.
- **Ambient life:** scattering birds, bolting rabbits and deer, crows, jumping fish; grass that sways and parts; drifting leaves, pollen, dust; rippling water; fireflies at dusk; biome particles (swamp steam, snow, heat shimmer); creaking machinery, flapping flags, radio static.
- **Lures:** distant loot glints, smoke from camps, cries for help (timed rescues), a radio signal that grows stronger, strange lights, crashed sparking drones.
- **Surprises:** creatures bursting from bushes, sand or trees; mimic crates; collapsing floors into cellars; a sleeping giant beast to sneak past or wake; chests that trigger a 30 s siege.
- **Events (1–2 a day):** supply drop (raiders race you), trader caravan (sometimes under attack), raider convoy on roads, meteor shower (rare ore that glows at night), storms (sandstorm, toxic fog, blizzard), migrating herd.
- **Places:** 8–12 handmade sites per island (each with a secret: hidden room, key, shortcut, puzzle or story clue), 3–5 dungeon hatches (short levels with a mini-boss), puzzles (power-routing, timed escapes, swarm rooms, hazard runs), story clues about the experiment, nests, survivors, traders.
- **Danger rings:** gentle near the centre, harder towards the edges and in harsh biomes. Night-only loot: glowing ore, rare creature drops, artefact flowers.

## 6. Island generation
1. Island shape, height and moisture from noise; coast, rivers, lakes.
2. Biomes: overgrown ruins and forest in the centre; toxic swamp, scorched wasteland and frozen highlands around the edge (sizes vary per run).
3. Stamp in handmade site prefabs (at least one per biome), dungeon hatches, nest spots, traders, survivors.
4. Roads and paths between sites.
5. Scatter nodes, decorations and ambient life per biome, clear of sites.
6. Fair start: wood, stone, food and water near the centre.
Store as Tilemaps in 32 × 32 chunks, streamed around each player.

| Biome | Hazard | Materials | Enemy flavour |
| --- | --- | --- | --- |
| Overgrown ruins and forest | Few | Wood, stone, scrap, cloth, berries | Mutated animals, scavengers |
| Toxic swamp | Poison pools, gas | Toxic resin, spore pods, copper | Acid bugs, fungus, toads |
| Scorched wasteland | Heat, sandstorms | Sulfur, steel scrap, oil | Burrowers, raider gangs, machines |
| Frozen highlands | Ice, blizzards | Crystal ore, alloy, hides | Armoured beasts, wraiths, frost drones |

## 7. Catalogues (summary; full tables in the design doc)

Build every catalogue as data: a spreadsheet exported to CSV, imported by an editor script into ScriptableObjects. Never hand-build items one by one.

### 7.1 Classes
| Class | Starting kit | Ability (cooldown) | Passive | Look |
| --- | --- | --- | --- | --- |
| Soldier | Pipe rifle, knife, 2 frags | Suppressing fire: 4 s double fire rate, no recoil (40 s) | +20% health, reload 15% faster | Dented helmet, olive vest, scarf, red armband; olive and khaki |
| Engineer | Nail pistol, hammer, turret kit | Deploy a 30 s turret anywhere (45 s) | Defences 20% cheaper, repairs 2×, can move turrets | Goggles, welding apron, turret backpack; safety orange and steel blue |
| Scavenger | Slingshot, crowbar, big backpack | Scan: reveals loot, secrets, enemies within 25 tiles for 8 s (30 s) | Gathers 30% faster, better rarity, free reroll | Tarp poncho, huge pack with a lantern; tan and teal |
| Medic | Dart pistol, bone saw, 3 bandages | Healing burst: 40% over 4 s to players and survivors (50 s) | Revive in 1.5 s from 3 tiles; healing +50% | Long coat with a cross, satchel, mask; off-white and teal |
| Pyro | Flare gun, molotovs, mine kit | Firewall: 6-tile line of fire for 6 s (35 s) | Immune to own fire; traps and mines +25% | Gas mask with round lenses, fuel tank; soot black and burnt orange |
| Hunter | Hunting bow, knife, trap kit | Mark prey: +50% damage taken for 10 s (20 s) | Crits +50%; animal drops up; companion | Horned hide hood, quiver, hawk or dog; green and bone white |
| Mystic | Wand of sparks, ritual dagger, ward stone | Blink 6 tiles, leaving a slowing field (12 s) | Artefacts recharge 30% faster; sees phasing enemies | Patchwork robe with lab tags, glowing caged shard, hovers; violet and cyan |
| Brawler | Spiked bat, scrap shield | Taunt slam: pulls attention 6 s, stuns small (30 s) | +40% health, -15% damage taken, melee kills heal 3% | Giant scrap shoulder pad, stop-sign shield, mohawk; rust red and yellow |
Each class: one signature silhouette shape, a two-colour scheme, idle and long-idle animations, signature ability animations, short voice barks. Player 2 picking the same class gets an alternate colour scheme.

### 7.2 Enemies (60: 15 per family, 5 per tier)
Roles: Rusher, Wrecker (walls), Hunter (players), Saboteur (turrets/lights), Sneaker (avoids light), Ranged, Flier, Burrower, Support, Siege. Every enemy: idle, move, wind-up, attack, hurt, stagger, death; a telegraphed signature move; a counter that rewards a weapon or defence.
- **Mutants and bugs** (greens/browns, goo). Low: Gnawer rats, Feral hound, Spitter toad, Ram beetle, Leech swarm. Medium: Bloat tick, Stalker, Broodmother, Sand wyrmling (burrower), Hornet cloud (flier). High: Hulking brute, Plague walker, Mantis reaper, Frost bull, Hive drone (flier).
- **Raiders** (rusty reds). Low: Scrapper, Raider gunner, Firebug, Shield grunt, Dog handler. Medium: Masked sniper, Demo runner, Cult shaman, Chain bruiser, Grenadier. High: Juggernaut, Cult prophet, Hookshot assassin, Flame trooper, Banner bearer.
- **Supernatural** (pale violet/cyan, motes). Low: Wisp (flier), Shade crawler, Husk, Floating eye, Fungal sprout. Medium: Wraith (phases through walls), Mirror mimic, Grave sentinel, Spore mother, Gloom hound. High: Rift walker, Banshee, Bone colossus, Puppeteer, Lab abomination.
- **Machines** (steel grey, orange lights, sparks). Low: Spark drone (flier), Scrap crawler, Rust hound, Sentry walker, Welder bot. Medium: Saw roller, Rocket drone (flier), Shield pylon, Mole drill (burrower), Hack spider. High: Scrap golem, Mortar tank, Hunter-killer mech, Swarm carrier (flier), Tesla walker.
- **Elite modifiers** (night 10+): Armoured, Burning, Splitting, Phasing, Swift, Shielded, Vampiric, Volatile, Frenzied, Commander; each a coloured outline + icon.
- **Bosses:** night 5 pool: Burrowmaw, The Ringleader, Mother Brood. Night 10: The Hollow Choir, Siege Crawler, Frost Matriarch. Night 15: The Puppet King, Warlord Kessa, Blight Titan. Night 20: The Overseer, The Dawnless. Each: 3 phases, telegraphed attacks, arena hazards, dusk warning sound, rare blueprint + trophy.

### 7.3 Weapons (93)
- **Melee (15):** Spiked bat, Rusty machete, Bone spear, Sledge mallet, Wrapped fists / Fire axe, Chainsaw, War hammer, Riot baton, Steel blade / Plasma cutter, Thunder maul, Grav hammer, Void scythe, Hydraulic fist.
- **Pistols and SMGs (12):** Pipe pistol, Nail gun, Old revolver, Pipe SMG / Service pistol, Hand cannon, Twin SMGs, Suppressed SMG / Rail pistol, Smart SMG, Ricochet revolver, Hornet pistol.
- **Rifles (12):** Pipe rifle, Scrap repeater, Hunting rifle, Lever carbine / Assault carbine, Burst rifle, Marksman rifle, Battle rifle / Pulse rifle, Gauss sniper, Anti-materiel rifle, Incendiary marksman rifle.
- **Shotguns (9):** Pipe shotgun, Double-barrel, Sawn-off / Pump shotgun, Auto shotgun, Dragon's breath / Flak cannon, Storm shotgun, Gravity shotgun.
- **Heavy (6):** Scrap nail sprayer / LMG, Flamethrower / Minigun, Napalm projector, Arc cannon.
- **Bows (9):** Short bow, Hunting bow, Hand crossbow / Compound bow, Repeating crossbow, Harpoon gun / Pulse bow, Blast crossbow, Volley longbow.
- **Throwables (12):** Molotov, Pipe bomb, Smoke bomb, Throwing knives / Frag, Sticky bomb, Flashbang, Cryo grenade / Cluster grenade, Black hole grenade, Napalm canister, EMP grenade.
- **Launchers (6):** Junk launcher / Grenade launcher, Rocket launcher / Swarm launcher, Mortar tube, Thermobaric launcher.
- **Weird tech (12):** Wand of sparks, Taser, Spore pistol, Leech staff / Tesla gun, Freeze ray, Gravity glove, Acid sprayer / Void wand, Chrono orb, Disintegrator, Hive jar.
(Slashes separate low / medium / high.) Each weapon has a distinct feel, not just bigger numbers: see the design doc for each one's hook.

### 7.4 Defences (60)
- **Walls:** Wooden palisade (150 hp), Plank wall (300), Stone wall (600) / Scrap-metal wall (900), Steel wall (1,400) / Alloy wall (2,200), Force wall (1,000 regenerating shield, 2 power). Walls auto-connect, upgrade in place, 3 crack stages.
- **Gates:** Wooden gate / Iron gate, Blast door (1 power) / Energy gate (3 power, lets players through).
- **Barricades:** Sandbags, Spike barricade / Razor wire, Tank traps, Electric fence (2) / Laser fence (4).
- **Turrets** (level up with kills): Crossbow ballista (0), Nail turret (2), Pipe gun turret (2) / Gun turret (3), Shotgun turret (3), Flame turret (3), Sniper tower (2), Flak cannon (3, anti-air), Mortar (2) / Tesla coil (6), Laser turret (6), Rocket battery (5), Freeze tower (5), Rail turret (8), Drone hive (6).
- **Traps:** Spike pit, Bear trap, Caltrops, Tar slick, Tripwire bomb / Landmine, Fire jet (1), Swinging blade (1), Shock floor (2), Saw trap (2) / Cryo mine, Gravity well (3), Plasma mine, Void snare (3).
- **Support:** Torch post, Floodlight (1), Alarm bell, Ammo crate, Watchtower / Repair drone station (2), Healing station (2), Battery bank (+5), Solar panel (+3 day/+1 night), Decoy beacon (1) / Shield generator (6), Ammo forge (4), Overcharger (5), Survivor bunker (2).
(Numbers in brackets are power use.)

### 7.5 Armour and trinkets (40)
- **Head (12):** Bandana mask, Hard hat, Hockey mask, Bone helm / Riot helmet, Gas mask, Night-vision goggles, Welding mask / Combat visor, Alloy helm, Psionic crown, Hazard hood.
- **Body (14):** Padded jacket, Tyre armour, Hide vest, Scrap plate / Kevlar vest, Riot armour, Ghillie suit, Firefighter coat, Hazmat suit / Exo-frame, Alloy plate, Reactive armour, Phase cloak, Frost-hide coat.
- **Trinkets (14):** Lucky rabbit's foot, Dog tags, Old compass, Rusty locket, Tin whistle / Ammo belt, Adrenal pump, Spark plug, Hunter's tooth, Scope charm / Second heart, Void shard, Old pocket watch, Generator key.

### 7.6 Also in the design doc (fully detailed there: read the tabs before building these)
- **Upgrade cards (144 + 8 synergies)** across Personal, Weapon, Class (6 per class), Base and Team; plus 30 item perks for rarity rolls (pierce, ignite, chain lightning on crit, explode on kill, faster reload, bigger magazine, life steal, extra knockback, ammo refund on kill, bonus damage to enemies attacking walls).
- **Consumables (40):** raw food, cooked meals with buffs, bandages, medkits, stims, antidotes, night-vision tonic, revive kits.
- **Materials (33) and stations (12):** low (wood, stone, scrap, cloth, bone, berries, raw meat), medium (steel, copper wire, gunpowder, circuit boards, toxic resin, sulfur, oil), high (alloy, power cells, void crystal, crystal ore, boss cores). Stations: Workbench I–III, Campfire/Stove, Smelter, Ammo bench, Chemistry table, Artefact altar.
- **Survivors:** 6 rescue situations, 5 jobs, 23 traits, e.g. Brave, Clumsy, Sharp-eyed, Night owl, Tinkerer, Glutton, Medic-trained, Coward, Lucky, Grumpy.
- **Places:** 16 handmade sites (4 per biome, each with a secret and a challenge), 6 dungeons with mini-bosses, 8 puzzle kinds, 8 lures, 8 surprises, 10 world events.
- **Look and sound** for every enemy and weapon (ElevenLabs prompts included) are in the Enemies and Weapons tabs.

## 8. Setup (do in order; the brothers do the sign-in steps)
1. **Check tools:** Unity Hub with Unity 6 LTS (the version TopDown Engine's Asset Store page supports) and Windows Build Support; Git + Git LFS (`git lfs install`); Blender; `uv`. Check with `git --version`, `git lfs version`, `uv --version`.
2. **Create the Unity project** in `Game/` inside this folder with the **Universal 2D** template (Unity Hub: New Project → Universal 2D). Keep `.gitignore` and `.gitattributes` from this folder at the repo root.
3. **Unity MCP:** install an MCP bridge for the Unity editor, such as MCP for Unity (github.com/CoplayDev/unity-mcp). **Read its README first** for current steps (usually Package Manager → Add package from git URL, then its Unity window configures Claude Code). Verify by listing scene objects through it.
4. **Blender MCP:** blender-mcp (github.com/ahujasid/blender-mcp). **Read its README first.** Usually: install `addon.py` in Blender, enable it, start the connection from the BlenderMCP sidebar tab, then `claude mcp add blender -- uvx blender-mcp`. Verify by asking Blender for scene info. Blender is for helpers (pre-rendered props, lighting references, particle sprite sheets), not the main art.
5. **TopDown Engine:** the brothers import it (Package Manager → My Assets → TopDown Engine → Download → Import). Then open a 2D demo scene and press Play; fix dependency errors per More Mountains' docs.
6. **Project settings:** Input System (or Both if TopDown Engine needs it); URP 2D renderer; Pixel Perfect Camera (PPU 16, reference 640 × 360); sprite import preset for `Assets/_Game/Art` (Point filter, no compression, PPU 16); Transparency Sort Mode Custom Axis (0, 1, 0).
7. **Git:** init, commit, push to a **private** GitHub repository (TopDown Engine is a paid asset; never make it public).

## 9. Project layout and conventions
```
Game/Assets/
  _Game/
    Scripts/  Core, Cycle (day/night), Waves, Nests, Base (build, power, generator), Combat (damage types, status, perks),
              Feedback (Feel wiring, numbers, pop-ups), Players (classes, co-op, revive), Camera (split screen),
              Enemies (brains, roles, elites, bosses), World (island gen, chunks, sites, events, ambient life),
              Items (data, importer, rarity, loot), Survivors, Cards, Meta (hub, unlocks, save), UI, Audio
    Art/  Data/  Prefabs/  Scenes/  Audio/
  TopDownEngine/ (third party, never edit)
```
- Namespace `DuskTillDawn.<Area>`; one assembly definition per area.
- **Never edit TopDown Engine or Feel files.** Extend with new abilities, components and subclasses.
- Keep rules (waves, power, damage, cards) in plain C# where practical; MonoBehaviours present them.
- **Performance:** 60 fps at 1080p in split screen with 150 enemies, 4 turrets and 300 projectiles. Pool projectiles, enemies, numbers, casings and effects. Enemy brains tick at 10 Hz. Horde movement uses a **flow field** per nest towards the generator, rebuilt when walls change. A* Pathfinding Project (grid) for individual pathing. Sprite atlases everywhere.

## 10. Sound with ElevenLabs
- Use the ElevenLabs connector if this session has it; otherwise the ElevenLabs API sound-effects endpoint with a key the brothers provide in an environment variable (never committed). Check the current API docs before calling.
- Generations spend credits: generate in batches of at most 20, listen-check by playing them in Unity, and never regenerate the same sound without a reason. Keep a `Audio/sounds.csv` log: name, prompt, duration, file, status.
- Make 3–4 short variations for frequent sounds (shots, hits, footsteps) and randomise pitch ±8% in Unity.
- **First batch (M1):** pistol shot, rifle shot, shotgun blast, shell casing bounce, bullet hit flesh, bullet hit metal, melee whoosh, melee heavy impact, enemy goo death, machine spark death, critical hit ping, kill pop, combo tick (rising), loot pickup, rare drop chime, legendary drop, player hurt grunt, dodge roll whoosh, perfect dodge time-slow, reload click, perfect reload ding.
- **Later batches:** each enemy family's attack, hurt and death; boss roars; turret fire per type; trap triggers; wall hits and breaks; building placed; generator hum and alarm; day ambience per biome; night ambience; dusk horn; dawn chime; UI clicks; card reveal; level up.

## 11. Fidelity passes (do after every milestone)
1. **Play it:** enter Play mode through the Unity MCP and run the milestone's scenario. Two players: if you can't drive two controllers, use the keyboard plus a scripted second player, and ask the brothers to test with real controllers.
2. **Look:** screenshot the Game view at 1080p, merged and split. Check pixel snapping (no blurry or shimmering sprites), sort order (lower objects in front), readability at night, UI legibility in each half.
3. **Feel:** check every Section 4 feedback fires, that hit-stop never freezes the other player, and that numbers don't overlap into mush.
4. **Console:** zero errors and zero warnings from our code.
5. **Performance:** Profiler during the heaviest moment; 60 fps target; fix spikes (garbage allocation, overdraw, physics).
6. **Write it down:** a short `Docs/fidelity/<milestone>.md` with screenshots, what was fixed, what is left.

## 12. Build order (milestones; each ends in a gate the brothers test)
| Milestone | Contents | Gate |
| --- | --- | --- |
| M0 Setup | Section 8; sprite exporter from Project 100 art code (32 × 32 characters, 4 directions, 6-frame walk) | A TopDown Engine demo runs with our sprites |
| M1 Combat feel | 1 player, 3 weapons (pistol, shotgun, bat), 3 enemies (Feral hound, Spitter toad, Ram beetle), all Section 4 feedback, first sounds | Shooting feels great |
| M2 Co-op | Second player, dynamic split camera, downed and revive, partner arrows | The camera feels right |
| M3 First night | Day-night clock, generator, wooden walls, a turret, one nest with waves, dawn screen | One night is fun |
| M4 Building and power | Full build mode, power budget, flow-field pathing, repairs, traps, night-build rules | Base layout changes outcomes |
| M5 The island | Procedural island, 4 biomes, gathering, crafting, workbench tiers, hunger | Days are fun on their own |
| M6 Content part one | Low and medium tiers, 30 enemies, 2 bosses, 4 classes, cards | A 10-night run is fun |
| M7 Living world | Handmade sites, dungeons, events, survivors, ambient life, lures | You want to explore |
| M8 Content part two | High tier, all 60 enemies, elites, all bosses, 8 classes | A full 20-night run |
| M9 Runs and polish | Hub, unlocks, trophies, difficulty, endless, full audio, settings | You play it for fun |

## 13. Where the existing work lives
- **Project 100** (the earlier AI-civilisation game whose art style this reuses): GitHub `LachyC123/Pirate`, branch `claude/lucid-brown-0yvt97`, folder `project100/`.
  - Procedural art code: `project100/src/client/game/art/` (characters, items, structures, terrain, palettes in `palette.ts`, pixel helper `px.ts`).
  - Build the sprite exporter by running that code in a headless browser (Playwright) and saving PNG sheets plus JSON (frame size, pivot at the feet, frame timings, hand/off-hand/head attachment points). Extend it for 32 × 32 bodies, new animations and every catalogue item.
- **Design document:** https://claude.ai/artifact/1AzYgQQacKJpbHfjCPqrjH

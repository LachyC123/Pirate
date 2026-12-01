# The Hundred (working title): project brief for Claude

You are helping two brothers build a **top-down pixel-art co-op survival game** in **Unity**, using **TopDown Engine**. This file is everything you need to know. Read it fully before doing anything, then follow **Setup** in order.

The full design document (with item catalogues for every category) is a Claude Doc:
https://claude.ai/artifact/2tD6YS7D2y5d2JLYv9AEXZ
If you have the Claude Docs tools, read it there; it is the source of truth when it differs from this file. If not, this file has the decisions that matter for setup and the first milestones.

---

## 1. What the game is

- **Pitch:** a top-down pixel-art survival game for **two players on one screen**, set inside the "Project 100" experiment. The players are dropped onto an island of **AI people** who gather, build, talk, trade, form clans, hold grudges and raid. Each wipe is a **season** (spring to winter) that ends with a winter storm shrinking the safe ground.
- **It plays like an online survival game** (gather, craft, build a base, raid, monuments with loot), but every name, item, monument and piece of art is **original**. Never copy names, maps, items or art from Rust or any other game.
- **Three things make it different:**
  1. **A living AI society.** 40 to 60 AI players with names, memories, clans and reputations. You can fight them, but also trade, bargain, recruit and betray. They follow exactly the same rules as players: same items, recipes, building, and they only know what they see and hear.
  2. **Seasons with a finale.** 20 in-game days per wipe (one day = 60 real minutes: 45 day, 15 night). Spring, summer, autumn, winter; from day 18 a storm shrinks the safe area.
  3. **Built for two.** Local co-op with a **dynamic split screen**: one view when the players are close, splitting along a diagonal when they separate, merging again when they meet. Revives, shared blueprints, two-person actions (boosting over walls, carrying heavy things together).
- **Platform:** Windows PC. Two controllers, or controller plus keyboard and mouse. **Local co-op only** for now; online play may come later, so keep game rules separate from presentation.

## 2. Decisions already made (do not change without asking)

| Topic | Decision |
| --- | --- |
| Engine | Unity 6 LTS (newest LTS that TopDown Engine supports), Universal Render Pipeline, 2D |
| Framework | TopDown Engine (More Mountains), plus its bundled Inventory Engine and Feel feedbacks |
| View | Top-down, three-quarter (fronts of walls and people visible) |
| Tiles | 16 × 16 px, Pixels Per Unit = 16 |
| Character frames | 32 × 32 px cells, body about 24 px tall |
| Directions | 4 body directions (left can be mirrored right) + a weapon arm that rotates freely to aim |
| Walk / run | 6 frames each |
| Screen | Drawn at 640 × 360, scaled ×3 to 1080p and ×2 to 720p (Pixel Perfect Camera) |
| Palette and look | Project 100's palette and style: warm, readable pixel art, 1 px dark outline, light from top-left |
| Inventory icons | 32 × 32 px; dropped items use the icon at 16 × 16 |
| Tiers | 6: Primitive, Wood, Stone, Iron, Alloy, Advanced (letters P W S I A X) |
| Benches | Workbench I (Wood, Stone), II (Iron), III (Alloy, Advanced) |
| Building | Full-tile pieces on the 16 px grid, one storey, roofs fade when inside. 5 grades: Frame, Wood, Stone, Iron, Alloy |
| Map | Procedural island, 1024 × 1024 tiles by default, stored in 32 × 32 tile chunks |
| Items | Data-driven: every item is a row in a spreadsheet, imported as ScriptableObjects. Never hand-build items one by one |

Still open (ask the brothers before assuming): working title, who does what, map size, offline catch-up rules, number of AI players.

## 3. Setup (do these in order, checking each works)

The human must do anything that needs their accounts, payment or a GUI install. Tell them clearly when it is their turn, then wait.

### 3.1 Check the tools (human installs anything missing)
- Unity Hub, with the Unity 6 LTS version that TopDown Engine's Asset Store page lists as supported. Include "Windows Build Support".
- Git and Git LFS (`git lfs install`).
- Blender (current version).
- uv (https://docs.astral.sh/uv/), needed by the MCP servers.
- TopDown Engine **bought** on the Unity Asset Store with the same Unity account used in Unity Hub.

Check with: `git --version`, `git lfs version`, `uv --version`, and look for Unity under `C:\Program Files\Unity\Hub\Editor\`.

### 3.2 Create the Unity project
- Create it **in this folder**, in a subfolder named `Game`, using the **Universal 2D** (URP 2D) template. Unity Hub is easiest (human clicks New Project → Universal 2D → location this folder, name `Game`). From the command line it can be done with `Unity.exe -batchmode -createProject <path>/Game -quit`, but then switch the project to URP 2D yourself.
- Copy `.gitignore` and `.gitattributes` from this folder into the repository root (they are written for a Unity project in `Game/`).

### 3.3 Connect Unity to Claude (Unity MCP)
- Use an MCP bridge package for the Unity editor, such as the open-source **MCP for Unity** (github.com/CoplayDev/unity-mcp). **Read its README first** for the current install steps; typically it is added through Package Manager → "Add package from git URL", then a window in Unity configures the connection for Claude Code.
- Confirm it works: ask Unity, through the MCP tools, to list the scene's objects.

### 3.4 Connect Blender to Claude (Blender MCP)
- Use **blender-mcp** (github.com/ahujasid/blender-mcp). **Read its README first.** Typically: install its `addon.py` in Blender (Edit → Preferences → Add-ons → Install from disk), enable it, open the BlenderMCP tab in the sidebar (N) and start the connection; then register the server with Claude Code (for example `claude mcp add blender -- uvx blender-mcp`).
- Confirm it works: ask Blender for the scene info.
- Note: the game is 2D pixel art. Blender is for optional helpers (pre-rendering props, lighting references), not the main art pipeline.

### 3.5 Import TopDown Engine (human)
- In Unity: Window → Package Manager → My Assets → TopDown Engine → Download → Import. The human must click this (it needs their Unity sign-in).
- Afterwards, open a TopDown Engine **2D demo scene** and press Play to confirm it runs with no errors. Fix any package dependency errors (Input System, Cinemachine version, etc.) following More Mountains' documentation for that engine version.

### 3.6 Project settings
- Player: Active Input Handling = Input System Package (or Both, if TopDown Engine needs it).
- Graphics: URP 2D renderer. Add a **Pixel Perfect Camera** with Assets PPU 16, Reference Resolution 640 × 360.
- Sprites: Filter Mode **Point**, Compression **None**, PPU **16**. Add an import preset for `Assets/_Game/Art`.
- Packages: Input System, Cinemachine, 2D Tilemap, 2D Sprite, Addressables (later).
- Transparency sort: Graphics → Transparency Sort Mode = Custom Axis (0, 1, 0), so lower objects draw in front.

### 3.7 Git
- `git init` at the repository root, commit, and push to a **private** GitHub repository (ask the brothers to create it, or use `gh` if it is set up).
- Never commit API keys, `Library/`, `Temp/`, `Logs/`, `UserSettings/` or build output.
- **Keep the repository private.** TopDown Engine is a paid Asset Store asset, and its licence does not allow sharing its files publicly. Ask the brothers to check its Asset Store licence for whether each person working on the project needs their own seat.

## 4. Project layout and conventions

```
Game/Assets/
  _Game/                 <- all our own work lives here
    Scripts/
      Core/              game state, tick, events
      Camera/            dynamic split screen
      Players/           local multiplayer, input
      Survival/          health, food, water, warmth, stamina, toxin
      Items/             item definitions, importer
      Crafting/          recipes, research, benches
      Building/          grid, pieces, grades, claim totem, upkeep
      Combat/            damage types, armour, hit zones
      World/             generation, biomes, chunks, monuments
      AI/                AI players (utility AI, far-away summary sim)
      Save/              saving and loading
      UI/                per-player HUD and menus
    Art/                 sprites and sheets (Point filter, PPU 16)
    Data/                item spreadsheet exports, ScriptableObjects
    Prefabs/
    Scenes/
  TopDownEngine/         third-party: do not edit
```

- **Namespace** `Hundred.<Area>` (for example `Hundred.Building`). One assembly definition per area folder.
- **Never edit TopDown Engine's files.** Extend it: subclass its classes, add new character abilities, or wrap it. Engine updates must stay possible.
- **Keep rules separate from drawing.** World rules (survival, crafting, building, raiding, AI decisions) are plain C# classes that do not depend on MonoBehaviours where practical. MonoBehaviours show the state and send player actions in. This lets far-away AI run without game objects, and makes online play possible later.
- **AI players use the same action code path as human players.** No special powers.
- **Performance:** sprite atlases for everything, cull off-screen objects, avoid one draw call per sprite. Target 60 fps at 1080p with the split screen on, under 300 draw calls per camera.
- **API keys** (if a language model is added later for AI personalities) stay out of the repository and out of builds.

## 5. Roadmap (current milestone: M0, then M1)

Each milestone ends in a playable build and a "gate" the brothers test together.

| Milestone | Contents | Gate |
| --- | --- | --- |
| M0 Pre-production | Design agreed, art spec, sprite exporter, item spreadsheet v1, this setup | All open decisions ticked |
| M1 Two-player prototype | Two players move and aim, gather from trees and rocks, dynamic split camera, one test map | The camera feels right |
| M2 Survival core | Stats, day and night, inventory, crafting, saving | 30 minutes is fun without combat |
| M3 Building | Pieces, grades, doors, claim totem, upkeep | A locked stone base stands |
| M4 Combat | Weapon classes, armour, animals, downed and revive | Fights against guards feel fair |
| M5 World | Map generation, biomes, chunks, first 3 monuments | Full map runs at 60 fps |
| M6 AI players v1 | Gather, build and fight by player rules | 20 AI play a day without getting stuck |
| M7 Raiding | Explosives, AI raids, turrets, alarms | AI raid you, you raid back |
| M8 Content at scale | 1,000+ items, all monuments, events | Item checker finds no orphans |
| M9 AI players v2 | Clans, memory, far-away simulation, optional language model | 50 AI last a 20-day wipe |
| M10 Polish | Audio, UI, balance, wipes, settings | The brothers finish a full wipe |

### M1 starting tasks (after setup)
1. A test scene: 64 × 64 tile grass map with trees and rocks (placeholder art is fine).
2. Two TopDown Engine 2D characters, each driven by its own device via the Input System (Player Input Manager). Movement, aim with right stick or mouse, a melee swing.
3. Gathering: hitting a tree gives wood, a rock gives stone, nodes deplete and respawn.
4. **Dynamic split screen** (custom; TopDown Engine does not do this):
   - Merged: one camera at the players' midpoint, zooming out up to 20% to keep both in view.
   - Split when the distance passes 70% of screen width; merge below 55% (the gap prevents flicker).
   - The split line is perpendicular to the line between the players, so each half shows which way the partner is.
   - At the moment of splitting, both cameras start exactly where the single camera was (no jump).
   - Implementation idea: two cameras rendering to render textures, combined by a shader that splits along the moving line; a 2 px divider. A plain left/right split is a settings option.
   - An arrow at the edge of each half points to the partner.
5. A minimal HUD per player (health, belt with 6 slots) drawn on that player's half.

## 6. Where existing work lives

The earlier project, **Project 100**, is in the GitHub repository `LachyC123/Pirate`, branch `claude/lucid-brown-0yvt97`, folder `project100/`. It is a TypeScript/Phaser AI-civilisation simulation with the art style this game reuses.
- Procedural art code (draws characters, items, buildings, terrain onto canvases): `project100/src/client/game/art/`
- Items and recipes (209 items, 169 recipes): `project100/src/shared/catalog.ts`
- Gear rules, combat, sight and cover, AI behaviour: `project100/src/server/sim/`
- Planned in M0: a **sprite-sheet exporter** that runs this art code and writes Unity-ready PNG sheets plus JSON (frame size, pivot at the feet, frame timings, attachment points for main hand, off hand, head and back), and new 32 × 32 character art with the full animation list (idle 4, walk 6, run 6, crouch, swim, gather, melee light and heavy, spear, throw, fire recoil, reload per class, use, heal, build, hammer, loot, hurt, downed, revive, death, sleep, emotes).

## 7. How to work with the brothers

- Explain things simply and step by step; they are learning Unity as they go.
- Before big or hard-to-undo actions (deleting files, changing project settings broadly, upgrading packages), say what you will do and ask.
- When a step needs them (sign-ins, purchases, clicking Import, testing with controllers), say exactly what to click, then wait.
- After each working step, commit with a clear message.
- Keep the design document and this file in sync: if a decision changes, update section 2 here.

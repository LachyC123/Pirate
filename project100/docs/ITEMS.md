# Items, resources and the tech tree

Generated from `src/shared/catalog.ts` by `scripts/gen-items-doc.ts`. Agents receive the same information (in compressed form) in their system prompt.

![A survivor in plate armour and a heavy helmet holding a pistol, beside one in a riot helmet (sandbox "Arm survivors" intervention in the offline demo)](screens/gear.png)

![Every item icon by tier](art-preview.png)

## How progression works

1. **Primitive (T0)**: everyone wakes with a rock and a torch. Wood, stone, bone and cloth make stone tools, spears, bows, bone weapons, cloth wraps and hide hoods anywhere.
2. **Smelting**: a **furnace** (20 stone, 10 wood) turns metal ore → metal, sulfur ore → sulfur, high-grade ore → high-grade metal and wood → charcoal. Ore needs a pickaxe; high-grade ore (rare, beside the cliffs) needs a metal pickaxe or jackhammer.
3. **Salvage (T1)** at a **workshop**: metal tools, machete, crossbow, pipe pistol and shotgun, molotovs, wooden/scrap armour, metal helmet, winter coat, medkits, gunpowder (charcoal + sulfur), pistol rounds and shells, locks and satchel charges.
4. **Gunsmith (T2)** at an **advanced workshop** (needs high-grade metal): war hammer, compound bow, revolver, double-barrel, hunting rifle, pipe grenades, plate armour, heavy helmet, rifle rounds, syringes, binoculars, explosive compound, springs and gears.
5. **Military (T3)** at an **engineering bench** (needs gears and electronics): SMG, assault rifle, pump shotgun, bolt-action sniper rifle, rocket launcher and rockets, demolition charges, chainsaw and jackhammer.

A better workbench can also make everything a lower one makes. Components (pipes, springs, gears, gun frames, electronics) turn up in ruins and supply drops; all but electronics can also be made at the higher benches. Pre-collapse gear (semi-auto pistol, riot vest and helmet) is found, not made.

Mechanics: body and head armour combine multiplicatively; heavy armour slows walking; warm clothing reduces cold; shotguns lose damage with distance; automatic weapons fire every minute but are less accurate; war hammers and rifle rounds partly ignore armour; molotovs burn wood-tier buildings but barely harm stone and not metal; rockets and thrown grenades splash everyone in the radius; the best tool carried is used automatically and powerful tools gather several units a minute.

### Weapons

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Club `club` | T0 primitive | 8 dmg | 2 wood @ anywhere |
| Spear `spear` | T0 primitive | 12 dmg | 2 wood + 1 stone @ anywhere |
| Bow `bow` | T0 primitive | 12 dmg, range 7, arrows, 3 min/shot | 3 wood + 1 cloth @ anywhere |
| Bone club `bone_club` | T0 primitive | 9 dmg | 4 bone @ anywhere |
| Bone knife `bone_knife` | T0 primitive | 7 dmg | 3 bone @ anywhere |
| Knife `knife` | T1 salvage | 8 dmg | 1 metal + 1 wood @ workshop |
| Machete `machete` | T1 salvage | 13 dmg | 4 metal + 1 wood @ workshop |
| Crossbow `crossbow` | T1 salvage | 20 dmg, range 8, arrows, 5 min/shot | 6 wood + 4 metal + 2 cloth @ workshop |
| Pipe pistol `pipe_pistol` | T1 salvage | 18 dmg, range 6, bullets, 3 min/shot | 6 metal + 1 pipes + 2 wood @ workshop |
| Pipe shotgun `pipe_shotgun` | T1 salvage | 38 dmg, range 3.5, shells, 4 min/shot | 6 metal + 2 pipes + 3 wood @ workshop |
| Molotov `molotov` | T1 salvage | blast 25 people / 40 structures, radius 2, fire | 2 low_grade_fuel + 1 cloth @ workshop |
| Satchel charge `satchel_charge` | T1 salvage | blast 45 people / 260 structures, radius 3 | 4 gunpowder + 2 cloth + 2 metal @ workshop |
| Sword `sword` | T2 gunsmith | 17 dmg | 6 metal + 1 wood + 1 leather @ advanced workshop |
| Semi-auto pistol `pistol` | T2 gunsmith | 26 dmg, range 9, bullets, 2 min/shot | found only |
| War hammer `war_hammer` | T2 gunsmith | 24 dmg, 3 min/shot | 8 metal + 1 hq_metal + 2 wood @ advanced workshop |
| Compound bow `compound_bow` | T2 gunsmith | 18 dmg, range 10, arrows, 3 min/shot | 6 wood + 4 metal + 1 springs @ advanced workshop |
| Revolver `revolver` | T2 gunsmith | 25 dmg, range 8, bullets, 2 min/shot | 10 metal + 1 springs + 1 pipes @ advanced workshop |
| Double-barrel shotgun `double_barrel` | T2 gunsmith | 48 dmg, range 4, shells, 3 min/shot | 10 metal + 2 pipes + 1 springs + 4 wood @ advanced workshop |
| Hunting rifle `hunting_rifle` | T2 gunsmith | 42 dmg, range 13, rifle_rounds, 4 min/shot | 12 metal + 6 wood + 1 springs + 1 pipes @ advanced workshop |
| Pipe grenade `pipe_grenade` | T2 gunsmith | blast 50 people / 60 structures, radius 2.5 | 4 gunpowder + 2 metal + 1 pipes @ advanced workshop |
| Submachine gun `smg` | T3 military | 18 dmg, range 8, bullets, rapid fire | 4 hq_metal + 1 gun_frame + 2 springs @ engineering bench |
| Assault rifle `assault_rifle` | T3 military | 27 dmg, range 11, rifle_rounds, rapid fire | 6 hq_metal + 1 gun_frame + 3 springs + 4 wood @ engineering bench |
| Pump shotgun `pump_shotgun` | T3 military | 55 dmg, range 5, shells, 2 min/shot | 4 hq_metal + 2 pipes + 2 springs @ engineering bench |
| Bolt-action sniper rifle `bolt_rifle` | T3 military | 80 dmg, range 16, rifle_rounds, 5 min/shot | 6 hq_metal + 1 gun_frame + 2 springs + 1 pipes @ engineering bench |
| Rocket launcher `rocket_launcher` | T3 military | range 10, rockets, 6 min/shot, blast 80 people / 300 structures, radius 2.5 | 8 hq_metal + 4 pipes + 1 electronics @ engineering bench |
| Demolition charge `demolition_charge` | T3 military | blast 70 people / 900 structures, radius 3 | 4 explosive_compound + 1 electronics + 2 cloth @ engineering bench |

### Ammunition

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Arrows `arrows` |  |  | 6× 1 wood + 1 stone @ anywhere |
| Pistol rounds `bullets` |  |  | 4× 1 gunpowder + 1 metal @ workshop |
| Shotgun shells `shells` |  |  | 3× 1 gunpowder + 1 metal @ workshop |
| Rifle rounds `rifle_rounds` |  |  | 3× 2 gunpowder + 1 metal @ advanced workshop |
| Rocket `rockets` |  |  | 10 gunpowder + 1 explosive_compound + 1 pipes + 2 metal @ engineering bench |

### Armour and clothing

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Cloth wraps `cloth_wraps` | T0 primitive | 8% body, 20% warmth | 5 cloth @ anywhere |
| Hide hood `hide_hood` | T0 primitive | 5% head, 15% warmth | 3 leather @ anywhere |
| Leather armour `leather_armor` | T1 salvage | 20% body, 25% warmth | 5 leather + 2 cloth @ workshop |
| Wooden armour `wooden_armor` | T1 salvage | 28% body, speed ×0.9 | 18 wood + 3 cloth @ workshop |
| Scrap armour `scrap_armor` | T1 salvage | 36% body, speed ×0.92 | 10 metal + 8 scrap + 2 cloth @ workshop |
| Metal helmet `metal_helmet` | T1 salvage | 15% head | 8 metal + 1 cloth @ workshop |
| Winter coat `winter_coat` | T1 salvage | 10% body, 75% warmth | 6 leather + 6 cloth @ workshop |
| Riot vest `riot_vest` | T2 gunsmith | 35% body | found only |
| Plate armour `plate_armor` | T2 gunsmith | 50% body, speed ×0.85 | 8 hq_metal + 12 metal + 4 leather @ advanced workshop |
| Heavy helmet `heavy_helmet` | T2 gunsmith | 28% head, speed ×0.97 | 4 hq_metal + 6 metal + 2 cloth @ advanced workshop |
| Riot helmet `riot_helmet` | T2 gunsmith | 20% head | found only |

### Tools

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Canteen `canteen` |  |  | 2 leather @ anywhere |
| Stone axe `axe` | T0 primitive | 10 dmg, wood ×2 | 2 wood + 2 stone @ anywhere |
| Stone pickaxe `pickaxe` | T0 primitive | 9 dmg, stone ×2, metal_ore ×1, sulfur_ore ×1 | 2 wood + 3 stone @ anywhere |
| Fishing rod `fishing_rod` | T0 primitive |  | 2 wood + 1 cloth @ anywhere |
| Rock `rock` | T0 primitive | 5 dmg, wood ×1.25, stone ×1.25 | 2 stone @ anywhere |
| Torch `torch` | T0 primitive | 6 dmg, light, deters wolves | 1 wood + 1 cloth + 1 animal_fat @ anywhere |
| Lock `lock` |  |  | 2 metal @ workshop |
| Hammer `hammer` | T1 salvage | 7 dmg | 1 wood + 1 metal @ workshop |
| Hoe `hoe` | T1 salvage |  | 2 wood + 1 metal @ workshop |
| Metal axe `metal_axe` | T1 salvage | 13 dmg, wood ×3 | 5 metal + 3 wood @ workshop |
| Metal pickaxe `metal_pickaxe` | T1 salvage | 12 dmg, stone ×3, metal_ore ×2, sulfur_ore ×2, hq_ore ×1 | 6 metal + 3 wood @ workshop |
| Binoculars `binoculars` | T2 gunsmith | +6 sight | 4 metal + 1 springs + 4 scrap @ advanced workshop |
| Chainsaw `chainsaw` | T3 military | 16 dmg, wood ×5 | 4 hq_metal + 2 gears + 2 low_grade_fuel @ engineering bench |
| Jackhammer `jackhammer` | T3 military | 12 dmg, stone ×5, metal_ore ×4, sulfur_ore ×4, hq_ore ×3 | 4 hq_metal + 2 gears + 1 springs @ engineering bench |

### Medical

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Medicinal herbs `herbs` |  | heal 2 | found only |
| Bandage `bandage` |  | heal 8 | 2× 1 cloth @ anywhere |
| Medicine `medicine` |  | heal 20 | 4 herbs @ campfire |
| Medkit `medkit` | T1 salvage | heal 50 | 2 medicine + 2 bandage + 1 cloth @ workshop |
| Medical syringe `syringe` | T2 gunsmith | heal 35 | 2 medicine + 1 metal + 1 low_grade_fuel @ advanced workshop |

### Food and drink

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Berries `berries` |  |  | found only |
| Raw meat `raw_meat` |  |  | found only |
| Cooked meat `cooked_meat` |  |  | 1 raw_meat @ campfire |
| Raw fish `raw_fish` |  |  | found only |
| Cooked fish `cooked_fish` |  |  | 1 raw_fish @ campfire |
| Wheat `wheat` |  |  | found only |
| Bread `bread` |  |  | 3 wheat @ campfire |
| Vegetables `vegetables` |  |  | found only |
| Stew `stew` |  |  | 2 vegetables + 1 raw_meat @ campfire |
| Canned food `canned_food` |  |  | found only |
| Water (canteen fill) `water` |  |  | found only |
| Dried meat `dried_meat` |  |  | 2× 2 cooked_meat @ campfire |

### Materials and components

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Wood `wood` |  |  | found only |
| Stone `stone` |  |  | found only |
| Metal `metal` |  |  | 2× 2 metal_ore + 1 wood @ furnace<br>2 scrap @ workshop |
| Scrap `scrap` |  |  | found only |
| Cloth `cloth` |  |  | 1 leather @ workshop |
| Leather `leather` |  |  | found only |
| Seeds `seeds` |  |  | found only |
| Old coin `old_coin` |  |  | found only |
| Jewellery `jewelry` |  |  | found only |
| Metal ore `metal_ore` |  |  | found only |
| Sulfur ore `sulfur_ore` |  |  | found only |
| High-grade ore `hq_ore` |  |  | found only |
| Sulfur `sulfur` |  |  | 2× 2 sulfur_ore + 1 wood @ furnace |
| Charcoal `charcoal` |  |  | 2× 3 wood @ furnace |
| High-grade metal `hq_metal` |  |  | 1 hq_ore + 2 wood @ furnace |
| Bone `bone` |  |  | found only |
| Animal fat `animal_fat` |  |  | found only |
| Low-grade fuel `low_grade_fuel` |  |  | 4× 3 animal_fat + 1 cloth @ campfire |
| Gunpowder `gunpowder` |  |  | 2× 3 charcoal + 2 sulfur @ workshop |
| Explosive compound `explosive_compound` |  |  | 5 gunpowder + 3 sulfur + 2 low_grade_fuel @ advanced workshop |
| Gears `gears` |  |  | 6 metal + 4 scrap @ advanced workshop |
| Springs `springs` |  |  | 4 metal + 1 hq_metal @ advanced workshop |
| Metal pipes `pipes` |  |  | 6 metal @ workshop |
| Gun frame `gun_frame` |  |  | 3 hq_metal + 10 metal + 1 springs @ engineering bench |
| Electronics `electronics` |  |  | found only |

## Resource nodes

| Node | Yields | Needs |
|---|---|---|
| tree | wood | — |
| pine | wood | — |
| berry_bush | berries | — |
| herb | herbs | — |
| rock | stone | — |
| ore | metal_ore | pickaxe or better |
| sulfur_ore | sulfur_ore | pickaxe or better |
| hq_ore | hq_ore | metal pickaxe or better |
| wild_wheat | wheat | — |
| scrap_heap | scrap | — |

## Structures

| Structure | Size | Materials | Notes |
|---|---|---|---|
| Campfire `campfire` | 1×1 | 3 wood, 2 stone | Cooking, warmth and light at night. Burns for about a day; add wood to keep it lit. |
| Tent `tent` | 1×1 | 3 wood, 3 cloth | Sleep shelter for one. Protects from cold and rain. |
| Lean-to shelter `shelter` | 2×1 | 8 wood | Simple shelter for two. |
| House `house` | 3×3 | 30 wood, 10 stone | Sturdy home for up to four sleepers, with a small store. |
| Storage chest `storage_chest` | 1×1 | 6 wood | Holds 60 weight of items. |
| Storehouse `storehouse` | 2×2 | 20 wood, 6 stone | Holds 300 weight of items. |
| Farm plot `farm_plot` | 3×3 | 2 wood | Plant seeds; vegetables grow over about two days. Harvest yields food and seeds. |
| Workshop `workshop` | 3×2 | 20 wood, 10 stone, 4 metal | Required to craft metal goods, armour and to process scrap. |
| Well `well` | 1×1 | 15 stone, 4 wood | A reliable water source anywhere. |
| Fence `fence` | 1×1 | 2 wood | Cheap barrier segment. |
| Stone wall `wall` | 1×1 | 4 stone, 1 wood | Strong barrier segment. |
| Gate `gate` | 1×1 | 5 wood, 1 metal | Barrier that the owner, their group and allied groups can pass through. |
| Watchtower `watchtower` | 2×2 | 16 wood, 4 stone | A guard posted here sees much further and shoots further. |
| Medical tent `medical_tent` | 2×2 | 6 cloth, 6 wood | Treatment here is twice as effective; resting here heals faster. |
| Meeting circle `meeting_area` | 3×3 | 8 wood, 6 stone | A place to gather. Speech here carries to everyone in the circle. |
| Grave `grave` | 1×1 | 2 stone | A marked grave or memorial with an inscription. |
| Furnace `furnace` | 1×2 | 20 stone, 10 wood | Smelts ore into metal, sulfur and high-grade metal, and wood into charcoal. |
| Advanced workshop `advanced_workshop` | 3×2 | 25 metal, 4 hq_metal, 20 wood, 10 stone | Tier 2 workbench: guns, grenades, plate armour, components. Also does everything a workshop does. |
| Engineering bench `engineering_bench` | 3×2 | 12 hq_metal, 30 metal, 4 gears, 1 electronics | Tier 3 workbench: military weapons, rockets, demolition charges, power tools. Does everything lower benches do. |
| Rain collector `rain_collector` | 1×1 | 10 wood, 4 cloth | Fills with drinkable water over time (more in rain); take "water" from it or drink beside it. |
| Spike trap `spike_trap` | 1×1 | 6 wood | Hidden spikes: anyone outside your group who steps on it is badly hurt. Breaks after triggering. |
| Auto-turret `auto_turret` | 1×1 | 10 hq_metal, 20 metal, 2 electronics, 2 gears | Shoots anyone within 8 tiles who is not you, your group or an ally. Load it with rifle rounds or pistol rounds using "store". |
| Banner `banner` | 1×1 | 2 wood, 1 cloth | Marks a claim. Carries a label. Counts strongly toward territory. |

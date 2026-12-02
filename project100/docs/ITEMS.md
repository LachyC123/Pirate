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

Mechanics: body armour, head armour and a carried shield combine multiplicatively; weapons fire the best ammunition of their family that you carry; carried attachments improve firearms; heavy armour slows walking; warm clothing reduces cold; shotguns lose damage with distance; automatic weapons fire every minute but are less accurate; war hammers and rifle rounds partly ignore armour; molotovs burn wood-tier buildings but barely harm stone and not metal; rockets and thrown grenades splash everyone in the radius; the best tool carried is used automatically and powerful tools gather several units a minute.

### Weapons

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Club `club` | T0 primitive | 8 dmg | 2 wood @ anywhere |
| Spear `spear` | T0 primitive | 12 dmg, fishing ×2.5 | 2 wood + 1 stone @ anywhere |
| Bow `bow` | T0 primitive | 12 dmg, range 7, arrows, 3 min/shot | 3 wood + 1 cloth @ anywhere |
| Bone club `bone_club` | T0 primitive | 9 dmg | 4 bone @ anywhere |
| Bone knife `bone_knife` | T0 primitive | 7 dmg | 3 bone @ anywhere |
| Sling `sling` | T0 primitive | 7 dmg, range 6, stone, 3 min/shot | 2 cloth + 1 leather @ anywhere |
| Stone knife `stone_knife` | T0 primitive | 6 dmg, rapid fire | 2 stone + 1 wood @ anywhere |
| Bone spear `bone_spear` | T0 primitive | 14 dmg, fishing ×2.5 | 2 wood + 2 bone @ anywhere |
| Pitchfork `pitchfork` | T0 primitive | 13 dmg, wheat ×1.5 | 4 wood + 2 bone @ anywhere |
| Stone mace `stone_mace` | T0 primitive | 13 dmg, 3 min/shot, pierces 20% armour, breaking ×2 | 2 wood + 4 stone + 1 rope @ anywhere |
| Knife `knife` | T1 salvage | 8 dmg | 1 metal + 1 wood @ workshop |
| Machete `machete` | T1 salvage | 13 dmg | 4 metal + 1 wood @ workshop |
| Crossbow `crossbow` | T1 salvage | 20 dmg, range 8, arrows, 5 min/shot | 6 wood + 4 metal + 2 cloth @ workshop |
| Pipe pistol `pipe_pistol` | T1 salvage | 18 dmg, range 6, bullets, 3 min/shot | 6 metal + 1 pipes + 2 wood @ workshop |
| Pipe shotgun `pipe_shotgun` | T1 salvage | 38 dmg, range 3.5, shells, 4 min/shot | 6 metal + 2 pipes + 3 wood @ workshop |
| Molotov `molotov` | T1 salvage | blast 25 people / 40 structures, radius 2, fire | 2 low_grade_fuel + 1 cloth @ workshop |
| Longbow `longbow` | T1 salvage | 16 dmg, range 9, arrows, 4 min/shot | 5 wood + 1 rope + 1 resin @ workshop |
| Cleaver `cleaver` | T1 salvage | 12 dmg, 2 min/shot | 1 metal_blade + 1 wood @ workshop |
| Spiked club `spiked_club` | T1 salvage | 14 dmg | 3 wood + 20 nails @ workshop |
| Nail gun `nailgun` | T1 salvage | 11 dmg, range 5, nails, rapid fire | 8 metal + 1 pipes + 1 springs @ workshop |
| Hand cannon `hand_cannon` | T1 salvage | 34 dmg, range 4, shells, 6 min/shot | 2 pipes + 4 metal + 2 wood @ workshop |
| Musket `musket` | T1 salvage | 30 dmg, range 9, bullets, 6 min/shot | 1 pipes + 5 metal + 5 wood @ workshop |
| Tin-can bomb `tin_bomb` | T1 salvage | blast 30 people / 45 structures, radius 2 | 3 gunpowder + 1 metal + 1 cloth @ workshop |
| Flare `flare` | T1 salvage | light, deters wolves, flare cloud r7, 30 min | 2× 1 gunpowder + 1 sulfur + 1 cloth @ workshop |
| Satchel charge `satchel_charge` | T1 salvage | blast 45 people / 260 structures, radius 3 | 4 gunpowder + 2 cloth + 2 metal @ workshop |
| Sword `sword` | T2 gunsmith | 17 dmg | 6 metal + 1 wood + 1 leather @ advanced workshop |
| Semi-auto pistol `pistol` | T2 gunsmith | 26 dmg, range 9, bullets, 2 min/shot | found only |
| War hammer `war_hammer` | T2 gunsmith | 24 dmg, 3 min/shot, pierces 40% armour, breaking ×3 | 8 metal + 1 hq_metal + 2 wood @ advanced workshop |
| Compound bow `compound_bow` | T2 gunsmith | 18 dmg, range 10, arrows, 3 min/shot | 6 wood + 4 metal + 1 springs @ advanced workshop |
| Revolver `revolver` | T2 gunsmith | 25 dmg, range 8, bullets, 2 min/shot | 10 metal + 1 springs + 1 pipes @ advanced workshop |
| Double-barrel shotgun `double_barrel` | T2 gunsmith | 48 dmg, range 4, shells, 3 min/shot | 10 metal + 2 pipes + 1 springs + 4 wood @ advanced workshop |
| Hunting rifle `hunting_rifle` | T2 gunsmith | 42 dmg, range 13, rifle_rounds, 4 min/shot | 12 metal + 6 wood + 1 springs + 1 pipes @ advanced workshop |
| Pipe grenade `pipe_grenade` | T2 gunsmith | blast 50 people / 60 structures, radius 2.5 | 4 gunpowder + 2 metal + 1 pipes @ advanced workshop |
| Combat knife `combat_knife` | T2 gunsmith | 13 dmg, rapid fire | 1 metal_blade + 1 hq_metal + 1 leather @ advanced workshop |
| Longsword `longsword` | T2 gunsmith | 22 dmg, 2 min/shot | 2 metal_blade + 2 hq_metal + 1 leather @ advanced workshop |
| Battle axe `battle_axe` | T2 gunsmith | 24 dmg, 3 min/shot, wood ×2.5, breaking ×3 | 2 metal_blade + 1 hq_metal + 3 wood @ advanced workshop |
| Flanged mace `mace` | T2 gunsmith | 20 dmg, 2 min/shot, pierces 45% armour, breaking ×3 | 3 hq_metal + 4 metal + 2 wood @ advanced workshop |
| Repeating crossbow `repeating_crossbow` | T2 gunsmith | 15 dmg, range 8, arrows, 2 min/shot | 6 wood + 6 metal + 2 springs + 1 rope @ advanced workshop |
| Lever-action rifle `lever_rifle` | T2 gunsmith | 34 dmg, range 11, rifle_rounds, 3 min/shot | 1 rifle_barrel + 8 metal + 4 wood + 1 springs @ advanced workshop |
| Semi-automatic rifle `semi_auto_rifle` | T2 gunsmith | 30 dmg, range 12, rifle_rounds, 2 min/shot | 1 rifle_barrel + 10 metal + 2 springs + 1 gears @ advanced workshop |
| Smoke grenade `smoke_grenade` | T2 gunsmith | smoke cloud r4, 20 min | 3 sulfur + 3 charcoal + 1 metal @ advanced workshop |
| Incendiary grenade `incendiary_grenade` | T2 gunsmith | blast 35 people / 120 structures, radius 2.5, fire | 4 low_grade_fuel + 2 gunpowder + 2 metal @ advanced workshop |
| Breaching charge `breaching_charge` | T2 gunsmith | blast 30 people / 520 structures, radius 1.5 | 2 explosive_compound + 4 gunpowder + 1 sheet_metal @ advanced workshop |
| Submachine gun `smg` | T3 military | 18 dmg, range 8, bullets, rapid fire | 4 hq_metal + 1 gun_frame + 2 springs @ engineering bench |
| Assault rifle `assault_rifle` | T3 military | 27 dmg, range 11, rifle_rounds, rapid fire | 6 hq_metal + 1 gun_frame + 3 springs + 4 wood @ engineering bench |
| Pump shotgun `pump_shotgun` | T3 military | 55 dmg, range 5, shells, 2 min/shot | 4 hq_metal + 2 pipes + 2 springs @ engineering bench |
| Bolt-action sniper rifle `bolt_rifle` | T3 military | 80 dmg, range 16, rifle_rounds, 5 min/shot | 6 hq_metal + 1 gun_frame + 2 springs + 1 pipes @ engineering bench |
| Rocket launcher `rocket_launcher` | T3 military | range 10, rockets, 6 min/shot, blast 80 people / 300 structures, radius 2.5 | 8 hq_metal + 4 pipes + 1 electronics @ engineering bench |
| Demolition charge `demolition_charge` | T3 military | blast 70 people / 900 structures, radius 3 | 4 explosive_compound + 1 electronics + 2 cloth @ engineering bench |
| Frag grenade `frag_grenade` | T3 military | blast 75 people / 80 structures, radius 3 | 1 explosive_compound + 3 gunpowder + 3 metal @ engineering bench |
| Marksman rifle `marksman_rifle` | T3 military | 48 dmg, range 14, rifle_rounds, 3 min/shot | 1 rifle_barrel + 1 gun_frame + 4 hq_metal + 2 springs @ engineering bench |
| Light machine gun `light_machine_gun` | T3 military | 25 dmg, range 11, rifle_rounds, rapid fire, speed ×0.9 | 2 rifle_barrel + 1 gun_frame + 8 hq_metal + 2 gears + 3 springs @ engineering bench |
| Flamethrower `flamethrower` | T3 military | 16 dmg, range 3.5, low_grade_fuel, rapid fire, speed ×0.92, ×12 vs structures, incendiary | 1 propane_tank + 3 pipes + 4 hq_metal + 1 springs @ engineering bench |
| Grenade launcher `grenade_launcher` | T3 military | range 9, launcher_grenade, 4 min/shot, blast 55 people / 110 structures, radius 2.5 | 2 pipes + 1 gun_frame + 6 hq_metal + 2 springs @ engineering bench |

### Ammunition

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Arrows `arrows` |  |  | 6× 1 wood + 1 stone @ anywhere |
| Pistol rounds `bullets` |  |  | 4× 1 gunpowder + 1 metal @ workshop |
| Shotgun shells `shells` |  |  | 3× 1 gunpowder + 1 metal @ workshop |
| Rifle rounds `rifle_rounds` |  | pierces 20% armour | 3× 2 gunpowder + 1 metal @ advanced workshop |
| Rocket `rockets` |  |  | 10 gunpowder + 1 explosive_compound + 1 pipes + 2 metal @ engineering bench |
| Nails `nails` |  |  | 20× 1 metal @ workshop |
| Bone arrows `bone_arrows` |  | loads as arrows, dmg ×0.85 | 6× 1 wood + 1 bone @ anywhere |
| Fire arrows `fire_arrows` |  | loads as arrows, dmg ×1.1, ×6 vs structures, incendiary | 4× 4 arrows + 1 low_grade_fuel + 1 cloth @ anywhere |
| High-velocity arrows `hv_arrows` |  | loads as arrows, dmg ×1.15, pierces 20% armour | 4× 1 wood + 1 metal @ workshop |
| Handmade shells `handmade_shells` |  | loads as shells, dmg ×0.7 | 3× 1 gunpowder + 2 stone @ workshop |
| Slug shells `slug_shells` |  | loads as shells, pierces 25% armour | 2× 1 gunpowder + 2 metal @ advanced workshop |
| High-velocity pistol rounds `hv_pistol_rounds` |  | loads as bullets, dmg ×1.1, pierces 25% armour | 4× 1 gunpowder + 1 metal + 1 hq_metal @ advanced workshop |
| Incendiary pistol rounds `incendiary_pistol_rounds` |  | loads as bullets, ×4 vs structures, incendiary | 4× 1 gunpowder + 1 metal + 1 sulfur @ advanced workshop |
| Incendiary rifle rounds `incendiary_rifle_rounds` |  | loads as rifle_rounds, pierces 20% armour, ×5 vs structures, incendiary | 3× 2 gunpowder + 1 metal + 2 sulfur @ advanced workshop |
| Explosive rifle rounds `explosive_rifle_rounds` |  | loads as rifle_rounds, dmg ×1.1, pierces 20% armour, ×15 vs structures | 3× 2 gunpowder + 1 metal + 1 explosive_compound @ engineering bench |
| Launcher grenade `launcher_grenade` |  |  | 2× 4 gunpowder + 2 metal + 1 explosive_compound @ engineering bench |

### Armour and clothing

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Cloth wraps `cloth_wraps` | T0 primitive | 8% body, 20% warmth | 5 cloth @ anywhere |
| Hide hood `hide_hood` | T0 primitive | 5% head, 15% warmth | 3 leather @ anywhere |
| Bone armour `bone_armor` | T0 primitive | 18% body, speed ×0.96 | 12 bone + 2 rope @ anywhere |
| Bone helmet `bone_helmet` | T0 primitive | 10% head | 5 bone + 1 leather @ anywhere |
| Fur cloak `fur_cloak` | T0 primitive | 6% body, 50% warmth | 6 leather + 1 sewing_kit @ anywhere |
| Leather armour `leather_armor` | T1 salvage | 20% body, 25% warmth | 5 leather + 2 cloth @ workshop |
| Wooden armour `wooden_armor` | T1 salvage | 28% body, speed ×0.9 | 18 wood + 3 cloth @ workshop |
| Scrap armour `scrap_armor` | T1 salvage | 36% body, speed ×0.92 | 10 metal + 8 scrap + 2 cloth @ workshop |
| Metal helmet `metal_helmet` | T1 salvage | 15% head | 8 metal + 1 cloth @ workshop |
| Winter coat `winter_coat` | T1 salvage | 10% body, 75% warmth | 6 leather + 6 cloth @ workshop |
| Padded jacket `padded_jacket` | T1 salvage | 15% body, 40% warmth | 10 cloth + 1 sewing_kit @ workshop |
| Bucket helmet `bucket_helmet` | T1 salvage | 12% head | 4 metal @ workshop |
| Road-sign vest `road_sign_vest` | T1 salvage | 32% body, speed ×0.95 | 2 sheet_metal + 6 scrap + 2 rope @ workshop |
| Ghillie suit `ghillie_suit` | T1 salvage | 4% body, 15% warmth, noticed at 45% range | 8 cloth + 4 rope + 1 sewing_kit @ workshop |
| Riot vest `riot_vest` | T2 gunsmith | 35% body | found only |
| Plate armour `plate_armor` | T2 gunsmith | 50% body, speed ×0.85 | 8 hq_metal + 12 metal + 4 leather @ advanced workshop |
| Heavy helmet `heavy_helmet` | T2 gunsmith | 28% head, speed ×0.97 | 4 hq_metal + 6 metal + 2 cloth @ advanced workshop |
| Riot helmet `riot_helmet` | T2 gunsmith | 20% head | found only |
| Chainmail `chainmail` | T2 gunsmith | 40% body, speed ×0.93 | 20 metal + 2 hq_metal @ advanced workshop |
| Gas mask `gas_mask` | T2 gunsmith | 4% head, 75% illness protection | 1 lens + 2 leather + 4 charcoal @ advanced workshop |
| Hazmat suit `hazmat_suit` | T2 gunsmith | 18% body, 35% warmth, 85% illness protection | 3 tarp + 6 cloth + 1 sewing_kit + 1 lens @ advanced workshop |
| Tactical vest `tactical_vest` | T3 military | 45% body | found only |
| Combat helmet `kevlar_helmet` | T3 military | 30% head | found only |
| Heavy plate suit `juggernaut_armor` | T3 military | 62% body, speed ×0.72 | 20 hq_metal + 6 sheet_metal + 8 leather @ engineering bench |
| Night-vision goggles `night_vision` | T3 military | 2% head, night vision | 2 lens + 1 electronics + 2 battery @ engineering bench |

### Tools and shields

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Canteen `canteen` |  | holds 4 water | 2 leather @ anywhere |
| Stone axe `axe` | T0 primitive | 10 dmg, wood ×2, breaking ×2 | 2 wood + 2 stone @ anywhere |
| Stone pickaxe `pickaxe` | T0 primitive | 9 dmg, stone ×2, metal_ore ×1, sulfur_ore ×1, breaking ×2 | 2 wood + 3 stone @ anywhere |
| Fishing rod `fishing_rod` | T0 primitive | fishing ×5 | 2 wood + 1 cloth @ anywhere |
| Rock `rock` | T0 primitive | 5 dmg, wood ×1.25, stone ×1.25 | 2 stone @ anywhere |
| Torch `torch` | T0 primitive | 6 dmg, light, deters wolves | 1 wood + 1 cloth + 1 animal_fat @ anywhere |
| Wooden shield `wooden_shield` | T0 primitive | speed ×0.97, shield 12% | 8 wood + 1 rope @ anywhere |
| Bone sickle `bone_sickle` | T0 primitive | berries ×1.5, herbs ×1.5, wheat ×2 | 3 bone + 1 wood @ anywhere |
| Water gourd `gourd` | T0 primitive | holds 2 water | 2 wood + 1 resin @ anywhere |
| Lock `lock` |  |  | 2 metal @ workshop |
| Hammer `hammer` | T1 salvage | 7 dmg, breaking ×2 | 1 wood + 1 metal @ workshop |
| Hoe `hoe` | T1 salvage |  | 2 wood + 1 metal @ workshop |
| Metal axe `metal_axe` | T1 salvage | 13 dmg, wood ×3, breaking ×2 | 5 metal + 3 wood @ workshop |
| Metal pickaxe `metal_pickaxe` | T1 salvage | 12 dmg, stone ×3, metal_ore ×2, sulfur_ore ×2, hq_ore ×1, breaking ×2 | 6 metal + 3 wood @ workshop |
| Scrap shield `scrap_shield` | T1 salvage | speed ×0.95, shield 18% | 2 sheet_metal + 2 wood @ workshop |
| Metal sickle `metal_sickle` | T1 salvage | 8 dmg, berries ×2.5, herbs ×2.5, wheat ×3 | 1 metal_blade + 1 wood @ workshop |
| Shovel `shovel` | T1 salvage | 9 dmg, stone ×1.5, scrap ×1.5 | 1 sheet_metal + 3 wood @ workshop |
| Sledgehammer `sledgehammer` | T1 salvage | 18 dmg, 3 min/shot, breaking ×3.5 | 10 metal + 3 wood @ workshop |
| Crowbar `crowbar` | T1 salvage | 10 dmg, breaking ×2, lock-breaking ×2 | 4 metal @ workshop |
| Fishing net `fishing_net` | T1 salvage | fishing ×9 | 6 rope @ anywhere |
| Lantern `lantern` | T1 salvage | +1 sight, light, deters wolves | 3 metal + 1 lens + 2 low_grade_fuel @ workshop |
| Water jug `water_jug` | T1 salvage | holds 8 water | 3 metal + 1 resin @ workshop |
| Sleeping bag `sleeping_bag` | T1 salvage | sleep outdoors sheltered | 6 cloth + 1 tarp + 1 sewing_kit @ workshop |
| Backpack `backpack` | T1 salvage | +15 carry | 4 leather + 4 cloth + 2 rope + 1 sewing_kit @ workshop |
| Spyglass `spyglass` | T1 salvage | +4 sight | 2 lens + 2 metal @ workshop |
| Binoculars `binoculars` | T2 gunsmith | +6 sight | 4 metal + 1 springs + 4 scrap @ advanced workshop |
| Riot shield `riot_shield` | T2 gunsmith | speed ×0.95, shield 26% | 3 hq_metal + 2 lens + 2 leather @ advanced workshop |
| Lockpick set `lockpick` | T2 gunsmith | lock-breaking ×4, silent | 1 hq_metal + 1 springs @ advanced workshop |
| Flashlight `flashlight` | T2 gunsmith | +2 sight, light, deters wolves | 1 lens + 1 battery + 2 metal @ advanced workshop |
| Large backpack `large_backpack` | T2 gunsmith | +28 carry | 6 leather + 2 tarp + 4 rope + 1 sewing_kit @ advanced workshop |
| Chainsaw `chainsaw` | T3 military | 16 dmg, wood ×5, breaking ×4 | 4 hq_metal + 2 gears + 2 low_grade_fuel @ engineering bench |
| Jackhammer `jackhammer` | T3 military | 12 dmg, stone ×5, metal_ore ×4, sulfur_ore ×4, hq_ore ×3, breaking ×4 | 4 hq_metal + 2 gears + 1 springs @ engineering bench |

### Weapon attachments

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Scope `scope` | T2 gunsmith | range ×1.3, +8% aim | 2 lens + 3 metal + 1 hq_metal @ advanced workshop |
| Silencer `silencer` | T2 gunsmith | quiet shots | 1 pipes + 4 metal + 2 cloth @ advanced workshop |
| Laser sight `laser_sight` | T3 military | +12% aim | 1 lens + 1 battery + 1 electronics @ engineering bench |

### Medical

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Medicinal herbs `herbs` |  | heal 2 | found only |
| Bandage `bandage` |  | heal 8 | 2× 1 cloth @ anywhere |
| Medicine `medicine` |  | heal 20 | 4 herbs @ campfire |
| Herbal poultice `herbal_poultice` | T0 primitive | heal 6 | 2× 3 herbs + 1 cloth @ anywhere |
| Medkit `medkit` | T1 salvage | heal 50 | 2 medicine + 2 bandage + 1 cloth @ workshop |
| Suture kit `suture_kit` | T1 salvage | heal 20 | 1 sewing_kit + 1 medicine + 1 cloth @ workshop |
| Painkillers `painkillers` | T1 salvage | heal 15, +10 energy | 2× 4 herbs + 1 medicine @ campfire |
| Medical syringe `syringe` | T2 gunsmith | heal 35 | 2 medicine + 1 metal + 1 low_grade_fuel @ advanced workshop |
| Antibiotics `antibiotics` | T2 gunsmith | heal 10 | 3 medicine + 1 sulfur @ advanced workshop |
| Adrenaline shot `adrenaline_shot` | T3 military | heal 20, +60 energy | 1 syringe + 2 medicine + 1 battery @ engineering bench |
| Blood bag `blood_bag` | T3 military | heal 70 | 3 medicine + 1 tarp + 1 syringe @ engineering bench |

### Food and drink

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Berries `berries` |  | +8 food | found only |
| Raw meat `raw_meat` |  | +14 food | found only |
| Cooked meat `cooked_meat` |  | +34 food | 1 raw_meat @ campfire |
| Raw fish `raw_fish` |  | +10 food | found only |
| Cooked fish `cooked_fish` |  | +26 food | 1 raw_fish @ campfire |
| Wheat `wheat` |  | +3 food | found only |
| Bread `bread` |  | +30 food | 3 wheat @ campfire |
| Vegetables `vegetables` |  | +15 food | found only |
| Stew `stew` |  | +50 food, +15 water | 2 vegetables + 1 raw_meat @ campfire |
| Canned food `canned_food` |  | +38 food | found only |
| Water (canteen fill) `water` |  | +35 water | found only |
| Dried meat `dried_meat` |  | +30 food | 2× 2 cooked_meat @ campfire |
| Flatbread `flatbread` |  | +18 food | 2 wheat @ campfire |
| Porridge `porridge` |  | +28 food, +10 water, warms 15 | 2 wheat + 1 water @ campfire |
| Fish soup `fish_soup` |  | +40 food, +20 water, warms 25 | 2 raw_fish + 1 water @ campfire |
| Vegetable soup `vegetable_soup` |  | +35 food, +20 water, warms 25 | 2 vegetables + 1 water @ campfire |
| Meat pie `meat_pie` |  | +60 food | 1 bread + 1 cooked_meat + 1 animal_fat @ campfire |
| Pemmican `pemmican` |  | +55 food, +10 energy | 2× 1 dried_meat + 4 berries + 1 animal_fat @ anywhere |
| Smoked fish `smoked_fish` |  | +24 food | 2× 2 cooked_fish @ campfire |
| Berry tea `berry_tea` |  | +4 food, +30 water, warms 25 | 3 berries + 1 water @ campfire |
| Herbal tea `herbal_tea` |  | heal 5, +25 water, warms 30 | 2 herbs + 1 water @ campfire |
| Coffee `coffee` |  | +10 water, +35 energy | found only |
| Soda `soda` |  | +6 food, +25 water, +5 energy | found only |
| Chocolate bar `chocolate` |  | +15 food, +10 energy | found only |
| Energy bar `energy_bar` |  | +20 food, +15 energy | found only |
| Crackers `crackers` |  | +18 food | found only |
| Canned beans `canned_beans` |  | +35 food | found only |
| Canned fish `canned_fish` |  | +30 food, +5 water | found only |
| Military ration `mre` |  | +60 food, +10 water, +15 energy | found only |

### Valuables

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Old coin `old_coin` |  |  | found only |
| Jewellery `jewelry` |  |  | found only |
| Pocket watch `pocket_watch` |  |  | found only |
| Silver ring `silver_ring` |  |  | found only |
| Gold bar `gold_bar` |  |  | found only |

### Materials and components

| Item | Tier | Stats | Made from |
|---|---|---|---|
| Wood `wood` |  |  | found only |
| Stone `stone` |  |  | found only |
| Metal `metal` |  |  | 2× 2 metal_ore + 1 wood @ furnace<br>2 scrap @ workshop<br>3× 3 scrap @ recycler (monuments) |
| Scrap `scrap` |  |  | found only |
| Cloth `cloth` |  |  | 1 leather @ workshop |
| Leather `leather` |  |  | found only |
| Seeds `seeds` |  |  | found only |
| Metal ore `metal_ore` |  |  | found only |
| Sulfur ore `sulfur_ore` |  |  | found only |
| High-grade ore `hq_ore` |  |  | found only |
| Sulfur `sulfur` |  |  | 2× 2 sulfur_ore + 1 wood @ furnace |
| Charcoal `charcoal` |  |  | 2× 3 wood @ furnace |
| High-grade metal `hq_metal` |  |  | 1 hq_ore + 2 wood @ furnace<br>5 scrap @ recycler (monuments) |
| Bone `bone` |  |  | found only |
| Animal fat `animal_fat` |  |  | found only |
| Low-grade fuel `low_grade_fuel` |  |  | 4× 3 animal_fat + 1 cloth @ campfire |
| Gunpowder `gunpowder` |  |  | 2× 3 charcoal + 2 sulfur @ workshop |
| Explosive compound `explosive_compound` |  |  | 5 gunpowder + 3 sulfur + 2 low_grade_fuel @ advanced workshop |
| Gears `gears` |  |  | 6 metal + 4 scrap @ advanced workshop<br>6 scrap @ recycler (monuments) |
| Springs `springs` |  |  | 4 metal + 1 hq_metal @ advanced workshop<br>6 scrap @ recycler (monuments) |
| Metal pipes `pipes` |  |  | 6 metal @ workshop<br>5 scrap @ recycler (monuments) |
| Gun frame `gun_frame` |  |  | 3 hq_metal + 10 metal + 1 springs @ engineering bench |
| Electronics `electronics` |  |  | 15 scrap @ recycler (monuments) |
| Rope `rope` |  |  | 2 cloth @ anywhere |
| Tarp `tarp` |  |  | 4 cloth + 1 animal_fat @ campfire |
| Pine resin `resin` |  |  | found only |
| Sheet metal `sheet_metal` |  |  | 4 metal @ workshop<br>4 scrap @ recycler (monuments) |
| Metal blade `metal_blade` |  |  | 3 metal @ workshop |
| Rifle barrel `rifle_barrel` |  |  | 2 hq_metal + 4 metal @ advanced workshop |
| Glass lens `lens` |  |  | found only |
| Battery `battery` |  |  | 4 scrap + 2 sulfur + 1 metal @ advanced workshop |
| Sewing kit `sewing_kit` |  |  | 2 bone + 1 cloth @ anywhere |
| Propane tank `propane_tank` |  |  | found only |
| Duct tape `duct_tape` |  |  | found only |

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
| Advanced workshop `advanced_workshop` | 3×2 | 20 metal, 4 hq_metal, 20 wood, 10 stone | Tier 2 workbench: guns, grenades, plate armour, components. Also does everything a workshop does. |
| Engineering bench `engineering_bench` | 3×2 | 12 hq_metal, 30 metal, 4 gears, 1 electronics | Tier 3 workbench: military weapons, rockets, demolition charges, power tools. Does everything lower benches do. |
| Rain collector `rain_collector` | 1×1 | 10 wood, 4 cloth | Fills with drinkable water over time (more in rain); take "water" from it or drink beside it. |
| Spike trap `spike_trap` | 1×1 | 6 wood | Hidden spikes: anyone outside your group who steps on it is badly hurt. Breaks after triggering. |
| Auto-turret `auto_turret` | 1×1 | 10 hq_metal, 20 metal, 2 electronics, 2 gears | Shoots anyone within 8 tiles who is not you, your group or an ally. Load it with rifle rounds or pistol rounds using "store". |
| Recycler `recycler` | 1×1 |  | An old machine at monuments that turns scrap into metal, high-grade metal, springs, gears, pipes, sheet metal and electronics (craft them while standing next to it). |
| Banner `banner` | 1×1 | 2 wood, 1 cloth | Marks a claim. Carries a label. Counts strongly toward territory. |

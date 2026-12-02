/** Regenerates docs/ITEMS.md from the catalogue: npx tsx scripts/gen-items-doc.ts */
import { writeFileSync } from 'node:fs';
import { ITEMS, RECIPES, STRUCTURES, NODES, type ItemDef, type Station } from '../src/shared/catalog';

const TIER = ['T0 primitive', 'T1 salvage', 'T2 gunsmith', 'T3 military'];
const ST: Record<Station, string> = { none: 'anywhere', campfire: 'campfire', furnace: 'furnace', workshop: 'workshop', advanced: 'advanced workshop', engineering: 'engineering bench', recycler: 'recycler (monuments)' };
const recipeFor = (id: string) => Object.entries(RECIPES).filter(([, r]) => r.output === id).map(([, r]) => `${r.qty > 1 ? `${r.qty}× ` : ''}${Object.entries(r.inputs).map(([k, q]) => `${q} ${k}`).join(' + ')} @ ${ST[r.station]}`).join('<br>') || 'found only';
const stats = (i: ItemDef) => {
  const p: string[] = [];
  if (i.damage) p.push(`${i.damage} dmg`);
  if ((i.range ?? 1) > 3) p.push(`range ${i.range}`);
  if (i.ammo) p.push(i.ammo);
  if (i.cooldown) p.push(i.cooldown <= 1 ? 'rapid fire' : `${i.cooldown} min/shot`);
  if (i.explosive) p.push(`blast ${i.explosive.agent} people / ${i.explosive.structure} structures, radius ${i.explosive.radius}${i.explosive.fire ? ', fire' : ''}`);
  if (i.armor) p.push(`${Math.round(i.armor * 100)}% ${i.slot ?? 'body'}`);
  if (i.warmth) p.push(`${Math.round(i.warmth * 100)}% warmth`);
  if (i.slow) p.push(`speed ×${i.slow}`);
  if (i.gatherMul) p.push(Object.entries(i.gatherMul).map(([k, v]) => `${k} ×${v}`).join(', '));
  if (i.heal) p.push(`heal ${i.heal}`);
  if (i.vision) p.push(`+${i.vision} sight`);
  if (i.light) p.push('light, deters wolves');
  if (i.ammoFamily && i.ammoFamily !== i.id) p.push(`loads as ${i.ammoFamily}`);
  if (i.ammoMul && i.ammoMul !== 1) p.push(`dmg ×${i.ammoMul}`);
  if (i.pierce) p.push(`pierces ${Math.round(i.pierce * 100)}% armour`);
  if (i.structMul) p.push(`×${i.structMul} vs structures`);
  if (i.incendiary) p.push('incendiary');
  if (i.breakMul) p.push(`breaking ×${i.breakMul}`);
  if (i.lockMul) p.push(`lock-breaking ×${i.lockMul}${i.id === 'lockpick' ? ', silent' : ''}`);
  if (i.guard) p.push(`shield ${Math.round(i.guard * 100)}%`);
  if (i.carryBonus) p.push(`+${i.carryBonus} carry`);
  if (i.waterCap) p.push(`holds ${i.waterCap} water`);
  if (i.bedroll) p.push('sleep outdoors sheltered');
  if (i.fishMul) p.push(`fishing ×${i.fishMul}`);
  if (i.stealth) p.push(`noticed at ${Math.round(i.stealth * 100)}% range`);
  if (i.nightVision) p.push('night vision');
  if (i.mod) p.push([i.mod.range ? `range ×${i.mod.range}` : '', i.mod.hit ? `+${Math.round(i.mod.hit * 100)}% aim` : '', i.mod.quiet ? 'quiet shots' : ''].filter(Boolean).join(', '));
  if (i.satiety) p.push(`+${i.satiety} food`);
  if (i.hydration) p.push(`+${i.hydration} water`);
  if (i.energy) p.push(`+${i.energy} energy`);
  if (i.warms) p.push(`warms ${i.warms}`);
  if (i.illnessResist) p.push(`${Math.round(i.illnessResist * 100)}% illness protection`);
  if (i.zone) p.push(`${i.zone.kind} cloud r${i.zone.radius}, ${i.zone.minutes} min`);
  return p.join(', ');
};
const table = (title: string, f: (i: ItemDef) => boolean) => {
  const rows = Object.values(ITEMS).filter(f).sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0));
  return `### ${title}\n\n| Item | Tier | Stats | Made from |\n|---|---|---|---|\n${rows.map((i) => `| ${i.name} \`${i.id}\` | ${i.tier != null ? TIER[i.tier] : ''} | ${stats(i)} | ${recipeFor(i.id)} |`).join('\n')}\n`;
};
const out = `# Items, resources and the tech tree

Generated from \`src/shared/catalog.ts\` by \`scripts/gen-items-doc.ts\`. Agents receive the same information (in compressed form) in their system prompt.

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

${table('Weapons', (i) => i.category === 'weapon')}
${table('Ammunition', (i) => i.category === 'ammo')}
${table('Armour and clothing', (i) => i.category === 'armor')}
${table('Tools and shields', (i) => i.category === 'tool')}
${table('Weapon attachments', (i) => i.category === 'attachment')}
${table('Medical', (i) => i.category === 'medical')}
${table('Food and drink', (i) => i.category === 'food' || i.category === 'drink')}
${table('Valuables', (i) => i.category === 'valuable')}
${table('Materials and components', (i) => !['weapon', 'ammo', 'armor', 'tool', 'medical', 'food', 'drink', 'attachment', 'valuable'].includes(i.category))}
## Resource nodes

| Node | Yields | Needs |
|---|---|---|
${Object.values(NODES).map((n) => `| ${n.kind} | ${n.yields} | ${n.needsTool ? n.needsTool.replace('_', ' ') + ' or better' : '—'} |`).join('\n')}

## Structures

| Structure | Size | Materials | Notes |
|---|---|---|---|
${Object.values(STRUCTURES).map((s) => `| ${s.name} \`${s.id}\` | ${s.w}×${s.h} | ${Object.entries(s.materials).map(([k, v]) => `${v} ${k}`).join(', ')} | ${s.desc} |`).join('\n')}
`;
writeFileSync(new URL('../docs/ITEMS.md', import.meta.url), out);
console.log('wrote docs/ITEMS.md', out.length);

/**
 * Visual "character sheet" pieces for the inspector: vitals, worn/held loadout, inventory grid with
 * item tooltips, and a record of what the person has done. Item facts come straight from the shared
 * catalogue, so what is shown is exactly what the simulation uses.
 */
import { useState, type ReactNode } from 'react';
import { ITEMS, RECIPES, type ItemDef } from '../../shared/catalog';
import { itemIconUrl } from './portrait';

const TIER_NAME = ['Primitive', 'Salvage', 'Gunsmith', 'Military'];
const TIER_COLOR = ['#a7835a', '#9aa0a6', '#6fa8dc', '#c9a227'];
const STATION: Record<string, string> = { none: 'anywhere', campfire: 'a campfire', furnace: 'a furnace', workshop: 'a workshop', advanced: 'an advanced workshop', engineering: 'an engineering bench', recycler: 'a recycler at a monument' };

/** Plain-language facts about an item, one per line. */
export function itemFacts(i: ItemDef): string[] {
  const f: string[] = [];
  if (i.damage) f.push(`Damage ${i.damage}${(i.range ?? 1) > 3 ? ` · range ${i.range} tiles` : ' · melee'}${i.cooldown ? ` · ${i.cooldown <= 1 ? 'rapid fire' : `one attack per ${i.cooldown} min`}` : ''}`);
  if (i.ammo) f.push(`Uses ${ITEMS[i.ammo]?.name.toLowerCase() ?? i.ammo.replace(/_/g, ' ')}`);
  if (i.explosive) f.push(`Blast: ${i.explosive.agent} to people, ${i.explosive.structure} to buildings, radius ${i.explosive.radius}${i.explosive.fire ? ', sets fires' : ''}`);
  if (i.throwable) f.push('Thrown (up to ~6 tiles)');
  if (i.zone) f.push(i.zone.kind === 'smoke' ? `Smoke cloud, ${i.zone.radius} tiles, ${i.zone.minutes} min` : `Lights ${i.zone.radius} tiles for ${i.zone.minutes} min`);
  if (i.ammoFamily && i.ammoFamily !== i.id) f.push(`Fits weapons that use ${ITEMS[i.ammoFamily]?.name.toLowerCase() ?? i.ammoFamily}`);
  if (i.ammoMul && i.ammoMul !== 1) f.push(`Damage ×${i.ammoMul}`);
  if (i.pierce) f.push(`Ignores ${Math.round(i.pierce * 100)}% of armour`);
  if (i.structMul) f.push(`×${i.structMul} against buildings`);
  if (i.incendiary) f.push('Burns (wooden buildings, bleeding)');
  if (i.armor) f.push(`${i.slot === 'head' ? 'Head' : 'Body'} armour: blocks ${Math.round(i.armor * 100)}%`);
  if (i.guard) f.push(`Shield: blocks ${Math.round(i.guard * 100)}% while carried`);
  if (i.warmth) f.push(`Warmth ${Math.round(i.warmth * 100)}%`);
  if (i.slow) f.push(`Slows walking to ${Math.round(i.slow * 100)}%`);
  if (i.stealth) f.push(`Camouflage: noticed at ${Math.round(i.stealth * 100)}% of normal range`);
  if (i.nightVision) f.push('Night vision');
  if (i.illnessResist) f.push(`${Math.round(i.illnessResist * 100)}% protection from illness`);
  if (i.gatherMul) f.push(`Gathers ${Object.entries(i.gatherMul).map(([k, v]) => `${k.replace(/_/g, ' ')} ×${v}`).join(', ')}`);
  if (i.breakMul) f.push(`Breaking locks and walls ×${i.breakMul}`);
  if (i.lockMul) f.push(`Opens locks ×${i.lockMul}${i.id === 'lockpick' ? ', silently' : ''}`);
  if (i.fishMul) f.push(`Fishing ×${i.fishMul}`);
  if (i.carryBonus) f.push(`+${i.carryBonus} carrying capacity`);
  if (i.waterCap) f.push(`Holds ${i.waterCap} drinks of water`);
  if (i.bedroll) f.push('Sleep outdoors, sheltered');
  if (i.vision) f.push(`+${i.vision} tiles of sight`);
  if (i.light) f.push('Gives light; wolves keep away');
  if (i.mod) f.push([i.mod.range ? `range ×${i.mod.range}` : '', i.mod.hit ? `+${Math.round(i.mod.hit * 100)}% accuracy` : '', i.mod.quiet ? 'quiet shots' : ''].filter(Boolean).join(', ') + ' (attachment)');
  if (i.satiety) f.push(`Food +${i.satiety}`);
  if (i.hydration) f.push(`Water +${i.hydration}`);
  if (i.energy) f.push(`Energy +${i.energy}`);
  if (i.warms) f.push(`Warms you (−${i.warms} cold)`);
  if (i.heal) f.push(`Heals ${i.heal}`);
  if (i.stopsBleeding) f.push('Stops bleeding');
  if (i.curesIllness) f.push('Cures illness');
  if (i.illnessChance) f.push(`${Math.round(i.illnessChance * 100)}% chance of food poisoning raw`);
  f.push(`Weight ${i.weight}`);
  return f;
}

function madeFrom(id: string): string {
  const r = Object.values(RECIPES).find((x) => x.output === id);
  if (!r) return 'Found, not made';
  return `Made at ${STATION[r.station]} from ${Object.entries(r.inputs).map(([k, q]) => `${q} ${ITEMS[k]?.name.toLowerCase() ?? k}`).join(', ')}`;
}

export function ItemTip({ id }: { id: string }) {
  const i = ITEMS[id];
  if (!i) return <div className="itip"><b>{id}</b></div>;
  return (
    <div className="itip" role="tooltip">
      <div className="itip-head">
        <img src={itemIconUrl(id)} alt="" />
        <div><b>{i.name}</b><div className="dim">{i.tier != null && <span style={{ color: TIER_COLOR[i.tier] }}>{TIER_NAME[i.tier]} · </span>}{i.category}</div></div>
      </div>
      <div className="itip-desc">{i.desc}</div>
      <ul>{itemFacts(i).map((f, k) => <li key={k}>{f}</li>)}</ul>
      <div className="dim itip-made">{madeFrom(id)}</div>
    </div>
  );
}

/** An item tile with a tooltip on hover, keyboard focus or tap. */
export function ItemSlot({ id, count, label, sub, big, equipped }: { id: string; count?: number; label?: string; sub?: ReactNode; big?: boolean; equipped?: boolean }) {
  const [open, setOpen] = useState(false);
  const i = ITEMS[id];
  const name = i?.name ?? id.replace(/_/g, ' ');
  return (
    <div className={`islot ${big ? 'big' : ''} ${equipped ? 'eq' : ''}`} tabIndex={0} role="button" aria-label={`${name}${count && count > 1 ? `, ${count}` : ''}. Show details`}
      onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onClick={() => setOpen((o) => !o)}
      style={i?.tier != null ? { ['--tier' as any]: TIER_COLOR[i.tier] } : undefined}>
      <img src={itemIconUrl(id)} alt="" />
      {count != null && count > 1 && <span className="cnt">{count > 999 ? '999+' : count}</span>}
      {(label || big) && <div className="islot-txt"><div className="nm">{label ?? name}</div>{sub && <div className="sub">{sub}</div>}</div>}
      {open && <ItemTip id={id} />}
    </div>
  );
}

function EmptySlot({ label, hint }: { label: string; hint: string }) {
  return <div className="islot big empty" aria-label={`${label}: none`}><div className="ph">—</div><div className="islot-txt"><div className="nm">{label}</div><div className="sub">{hint}</div></div></div>;
}

// ------------------------------------------------------------------ vitals

const VITALS: [key: string, label: string, icon: string][] = [['health', 'Health', '❤'], ['satiety', 'Food', '🍖'], ['hydration', 'Water', '💧'], ['energy', 'Energy', '⚡']];

export function Vitals({ needs }: { needs: any }) {
  const chips: [string, string][] = [];
  if (needs.bleeding > 0) chips.push(['bad', `🩸 Bleeding ${'●'.repeat(needs.bleeding)}`]);
  if (needs.illness > 0) chips.push(['warn', `🤒 Ill (${needs.illness})`]);
  if (needs.cold > 40) chips.push([needs.cold > 70 ? 'bad' : 'warn', `🥶 ${needs.cold > 70 ? 'Freezing' : 'Cold'} (${needs.cold})`]);
  return (
    <div className="vitals">
      {VITALS.map(([k, label, icon]) => {
        const v = Math.max(0, Math.min(100, needs[k]));
        const level = v < 25 ? 'low' : v < 50 ? 'mid' : 'ok';
        return (
          <div className={`vital ${level}`} key={k} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
            <div className="vital-top"><span aria-hidden>{icon}</span><span>{label}</span><b>{Math.round(v)}</b></div>
            <div className="track"><div className="fill" style={{ width: `${v}%` }} /></div>
            {level === 'low' && <div className="vital-warn">{k === 'health' ? 'in danger' : k === 'energy' ? 'exhausted' : k === 'satiety' ? 'starving' : 'parched'}</div>}
          </div>
        );
      })}
      {chips.length > 0 && <div className="row" style={{ gridColumn: '1 / -1' }}>{chips.map(([c, t]) => <span key={t} className={`badge ${c}`}>{t}</span>)}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ loadout

export function Loadout({ d }: { d: any }) {
  const g = d.gear;
  if (!g) return null;
  const eq = d.equipped;
  const pct = (v: number) => `${v}%`;
  return (
    <>
      <div className="loadout">
        {g.weapon ? <ItemSlot id={g.weapon} big equipped label={`Weapon · ${ITEMS[g.weapon]?.name ?? g.weapon}`} sub={<>
          {g.damage > 0 ? `${g.damage} dmg` : 'explosive'} · {g.ranged ? `${g.range} tiles` : 'melee'}
          {g.ammo && <> · <span className={g.ammoCount ? '' : 'neg'}>{g.ammoCount} {ITEMS[g.round ?? g.ammo]?.name.toLowerCase() ?? g.ammo}{g.ammoCount ? '' : ' — EMPTY'}</span></>}
          {g.pierce > 0 && <> · pierces {g.pierce}%</>}
        </>} /> : <EmptySlot label="Weapon" hint="bare hands (4 dmg)" />}
        {eq.armor ? <ItemSlot id={eq.armor} big equipped label={`Body · ${ITEMS[eq.armor]?.name}`} sub={`blocks ${Math.round((ITEMS[eq.armor]?.armor ?? 0) * 100)}%${ITEMS[eq.armor]?.warmth ? ` · warm ${Math.round(ITEMS[eq.armor].warmth! * 100)}%` : ''}`} /> : <EmptySlot label="Body" hint="no armour" />}
        {eq.head ? <ItemSlot id={eq.head} big equipped label={`Head · ${ITEMS[eq.head]?.name}`} sub={`blocks ${Math.round((ITEMS[eq.head]?.armor ?? 0) * 100)}%`} /> : <EmptySlot label="Head" hint="no helmet" />}
        {g.shield ? <ItemSlot id={g.shield} big equipped label={`Shield · ${ITEMS[g.shield]?.name}`} sub={`blocks ${Math.round((ITEMS[g.shield]?.guard ?? 0) * 100)}%`} /> : <EmptySlot label="Shield" hint="none carried" />}
        {g.pack ? <ItemSlot id={g.pack} big equipped label={`Pack · ${ITEMS[g.pack]?.name}`} sub={`+${ITEMS[g.pack]?.carryBonus} capacity`} /> : <EmptySlot label="Pack" hint="no backpack" />}
        {g.mods.length > 0 && g.mods.map((m: string) => <ItemSlot key={m} id={m} big equipped label={`Attachment · ${ITEMS[m]?.name}`} sub={g.ranged ? 'fitted' : 'needs a firearm'} />)}
      </div>
      <div className="derived">
        <Stat icon="🛡" label="Protection" value={pct(g.protection)} title="Share of each hit blocked by body armour, helmet and shield combined" />
        <Stat icon="🔥" label="Warmth" value={pct(g.warmth)} title="How much worn clothing reduces cold" />
        <Stat icon="👟" label="Speed" value={pct(g.speed)} title="Walking speed after heavy armour and weapons" />
        <Stat icon="👁" label="Sight" value={`${g.vision} tiles`} title="How far they can see right now (night, weather, binoculars, towers)" />
        {g.stealth > 0 && <Stat icon="🌿" label="Concealment" value={pct(g.stealth)} title={`How much harder they are to notice right now${g.coverWhy?.length ? ': ' + g.coverWhy.join(', ') : ''}`} />}
        {g.illnessResist > 0 && <Stat icon="😷" label="Illness guard" value={pct(g.illnessResist)} />}
        {g.nightVision && <Stat icon="🟢" label="Night vision" value="on" />}
        {g.light && <Stat icon="🔦" label="Light" value="carried" />}
      </div>
      <div className="carry" title="Carried weight / capacity">
        <span>🎒 Carrying</span>
        <div className="track"><div className="fill" style={{ width: `${Math.min(100, g.carry.weight / g.carry.cap * 100)}%`, background: g.carry.weight > g.carry.cap ? 'var(--bad)' : g.carry.weight > g.carry.cap * 0.85 ? 'var(--warn)' : 'var(--accent)' }} /></div>
        <b>{g.carry.weight} / {g.carry.cap}</b>
      </div>
    </>
  );
}

function Stat({ icon, label, value, title }: { icon: string; label: string; value: string; title?: string }) {
  return <div className="dstat" title={title}><span aria-hidden>{icon}</span><div><div className="dim">{label}</div><b>{value}</b></div></div>;
}

// ------------------------------------------------------------------ inventory

const GROUPS: [string, (i: ItemDef | undefined) => boolean][] = [
  ['Weapons', (i) => i?.category === 'weapon'], ['Ammunition', (i) => i?.category === 'ammo'], ['Armour', (i) => i?.category === 'armor'],
  ['Tools', (i) => i?.category === 'tool' || i?.category === 'attachment'], ['Food & drink', (i) => i?.category === 'food' || i?.category === 'drink' || i?.category === 'seed'],
  ['Medical', (i) => i?.category === 'medical'], ['Materials', (i) => i?.category === 'material'], ['Valuables', (i) => i?.category === 'valuable'],
];

export function InventoryGrid({ inventory, equipped }: { inventory: Record<string, number>; equipped: Record<string, string | null | undefined> }) {
  const entries = Object.entries(inventory).filter(([, n]) => n > 0);
  if (!entries.length) return <div className="dim">Carrying nothing.</div>;
  const used = new Set<string>();
  const eqSet = new Set(Object.values(equipped).filter(Boolean) as string[]);
  return (
    <div className="invgroups">
      {GROUPS.map(([title, f]) => {
        const items = entries.filter(([k]) => !used.has(k) && f(ITEMS[k])).sort(([a], [b]) => (ITEMS[b]?.tier ?? -1) - (ITEMS[a]?.tier ?? -1));
        for (const [k] of items) used.add(k);
        if (!items.length) return null;
        return (
          <div key={title} className="invgroup">
            <div className="invgroup-h">{title}</div>
            <div className="igrid">{items.map(([k, n]) => <ItemSlot key={k} id={k} count={n} equipped={eqSet.has(k)} />)}</div>
          </div>
        );
      })}
      {entries.some(([k]) => !used.has(k)) && (
        <div className="invgroup"><div className="invgroup-h">Other</div><div className="igrid">{entries.filter(([k]) => !used.has(k)).map(([k, n]) => <ItemSlot key={k} id={k} count={n} />)}</div></div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ record

export function RecordTiles({ d }: { d: any }) {
  const s = d.stats;
  const gathered = Object.values(s.gathered ?? {}).reduce((x: number, y: any) => x + y, 0) as number;
  const crafted = Object.values(s.crafted ?? {}).reduce((x: number, y: any) => x + y, 0) as number;
  const topCraft = Object.entries(s.crafted ?? {}).sort((a: any, b: any) => (ITEMS[b[0]]?.tier ?? 0) - (ITEMS[a[0]]?.tier ?? 0))[0]?.[0];
  const tiles: [string, string, number | string, string?][] = [
    ['📅', 'Days alive', d.ageDays],
    ['⚔', 'Kills', s.kills],
    ['💥', 'Damage dealt', Math.round(s.damageDealt)],
    ['🩹', 'Damage taken', Math.round(s.damageTaken ?? 0)],
    ['🗝', 'Raids', s.raids ?? 0],
    ['🖐', 'Thefts', s.stolen],
    ['🔨', 'Built', s.built],
    ['🛠', 'Crafted', crafted, topCraft ? `best: ${ITEMS[topCraft]?.name}` : undefined],
    ['🪓', 'Gathered', gathered],
    ['⚕', 'Patients treated', s.treated],
    ['🤝', 'Trades', s.trades ?? 0],
    ['🎁', 'Gifts given', s.given],
    ['💬', 'Conversations', s.conversations],
    ['🔍', 'Containers searched', s.searched ?? 0],
  ];
  return (
    <div className="rtiles">
      {tiles.map(([icon, label, v, sub]) => (
        <div className={`rtile ${v ? '' : 'zero'}`} key={label} title={sub}>
          <span aria-hidden>{icon}</span><b>{v}</b><div className="dim">{label}</div>
        </div>
      ))}
    </div>
  );
}

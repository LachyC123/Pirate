/**
 * Art contact sheet. Bundled by scripts/art-preview.mjs and rendered in headless Chromium.
 * Every sprite is drawn with the real art module and scaled up with nearest-neighbour.
 */
import { art } from '../../src/client/game/art';
import { TILE, CHAR_W, CHAR_H, CHAR_COLS } from '../../src/client/game/art/contract';
import { ARMOR_BODY, ARMOR_HEAD } from '../../src/client/game/art/armor';
import { missingIcons } from '../../src/client/game/art/check';
import { T, ITEM_IDS, ITEMS, STRUCTURES } from '../../src/shared/catalog';
import type { Appearance } from '../../src/shared/protocol';

declare global { interface Window { __done?: boolean; __timing?: Record<string, number> } }

const timing: Record<string, number> = {};
const root = document.body;
root.style.cssText = 'margin:0;padding:16px;background:#15181c;color:#d8d2c4;font:13px/1.3 system-ui,sans-serif;width:1400px';

function section(id: string, title: string): HTMLDivElement {
  const d = document.createElement('div');
  d.id = id;
  d.style.cssText = 'margin:0 0 18px 0;padding:10px;background:#1d2126;border-radius:6px;display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end';
  const h = document.createElement('div');
  h.textContent = title;
  h.style.cssText = 'width:100%;font-weight:600;color:#f0e6cc;font-size:15px';
  d.appendChild(h);
  root.appendChild(d);
  return d;
}

function scaled(src: HTMLCanvasElement, k: number, bg?: string | HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width * k; c.height = src.height * k;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  if (typeof bg === 'string') { ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height); }
  else if (bg) ctx.drawImage(bg, 0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

function labelled(parent: HTMLElement, el: HTMLElement, text: string) {
  const w = document.createElement('div');
  w.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:3px';
  w.appendChild(el);
  const t = document.createElement('div');
  t.textContent = text;
  t.style.cssText = 'font-size:11px;color:#9a9486';
  w.appendChild(t);
  parent.appendChild(w);
}

/** A grass/dirt backdrop rendered by the real terrain renderer. */
function backdrop(wTiles: number, hTiles: number, code: number = T.GRASS): HTMLCanvasElement {
  const ter = new Uint8Array(wTiles * hTiles).fill(code);
  const c = document.createElement('canvas');
  c.width = wTiles * TILE; c.height = hTiles * TILE;
  art.renderTerrainChunk(c.getContext('2d')!, ter, wTiles, hTiles, 0, 0, wTiles, hTiles, 7);
  return c;
}

function onGround(spr: HTMLCanvasElement, wTiles: number, hTiles: number, k: number, code: number = T.GRASS): HTMLCanvasElement {
  const bg = backdrop(wTiles, hTiles, code);
  const ctx = bg.getContext('2d')!;
  ctx.drawImage(spr, Math.floor((bg.width - spr.width) / 2), bg.height - spr.height - 4);
  return scaled(bg, k);
}

const looks: Appearance[] = [
  { skin: 0, hair: 4, hairStyle: 0, shirt: 0, pants: 0, build: 1, accessory: 0 },
  { skin: 1, hair: 5, hairStyle: 1, shirt: 5, pants: 2, build: 0, accessory: 2 },
  { skin: 2, hair: 1, hairStyle: 2, shirt: 2, pants: 1, build: 1, accessory: 3 },
  { skin: 3, hair: 0, hairStyle: 3, shirt: 7, pants: 3, build: 2, accessory: 1 },
  { skin: 4, hair: 0, hairStyle: 4, shirt: 11, pants: 4, build: 1, accessory: 0 },
  { skin: 5, hair: 6, hairStyle: 5, shirt: 8, pants: 5, build: 0, accessory: 3 },
  { skin: 2, hair: 3, hairStyle: 1, shirt: 9, pants: 0, build: 2, accessory: 1 },
  { skin: 1, hair: 7, hairStyle: 0, shirt: 4, pants: 3, build: 1, accessory: 2 },
];

// ------------------------------------------------------------------ characters
{
  const t0 = performance.now();
  const sec = section('characters', 'Characters: full sheets (cols idle, walkA, walkB, workA, workB, attackA, attackB, sleep, dead; rows down/left/right/up)');
  for (const a of looks) {
    const sheet = art.drawCharacterSheet(a);
    labelled(sec, scaled(sheet, 2, '#5d7f3d'), `skin ${a.skin} hair ${a.hair}/${a.hairStyle} shirt ${a.shirt} pants ${a.pants} build ${a.build} acc ${a.accessory}`);
  }
  timing.characters = performance.now() - t0;
}
{
  const sec = section('lineup', 'Lineup: idle down/left/up for many combinations on grass (3x)');
  const n = 24;
  const strip = document.createElement('canvas');
  strip.width = n * CHAR_W; strip.height = CHAR_H * 3;
  const ctx = strip.getContext('2d')!;
  for (let i = 0; i < n; i++) {
    const a: Appearance = { skin: i % 6, hair: (i * 3) % 8, hairStyle: i % 6, shirt: i % 12, pants: (i * 5) % 6, build: (i * 7) % 3, accessory: Math.floor(i / 6) % 4 };
    const sheet = art.drawCharacterSheet(a);
    for (const [ri, row] of [0, 1, 3].entries()) ctx.drawImage(sheet, 0, row * CHAR_H, CHAR_W, CHAR_H, i * CHAR_W, ri * CHAR_H, CHAR_W, CHAR_H);
  }
  const bg = backdrop(Math.ceil(strip.width / TILE), Math.ceil(strip.height / TILE));
  const c2 = document.createElement('canvas'); c2.width = strip.width; c2.height = strip.height;
  const x2 = c2.getContext('2d')!; x2.drawImage(bg, 0, 0); x2.drawImage(strip, 0, 0);
  sec.appendChild(scaled(c2, 3));
}
{
  const sec = section('portraits', 'Portraits (72 px and 34 px)');
  for (let i = 0; i < 12; i++) {
    const a: Appearance = i < looks.length ? looks[i] : { skin: i % 6, hair: (i * 5) % 8, hairStyle: (i * 5) % 6, shirt: (i * 7) % 12, pants: i % 6, build: i % 3, accessory: (i * 3) % 4 };
    labelled(sec, art.drawPortrait(a, 72), `#${i}`);
  }
  for (let i = 0; i < 8; i++) labelled(sec, art.drawPortrait(looks[i], 34), '34');
}

// ------------------------------------------------------------------ animals
{
  const sec = section('animals', 'Animals (cols idle, walkA, walkB, attack; rows down/left/right/up) 3x');
  for (const k of ['rabbit', 'deer', 'boar', 'wolf']) labelled(sec, scaled(art.drawAnimalSheet(k), 3, backdrop(5, 5)), k);
}

// ------------------------------------------------------------------ nodes
{
  const t0 = performance.now();
  const sec = section('nodes', 'Resource nodes: full / partial / empty, variants 0-3 (2x on grass)');
  for (const k of ['tree', 'pine', 'berry_bush', 'herb', 'rock', 'ore', 'sulfur_ore', 'hq_ore', 'wild_wheat', 'scrap_heap']) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;align-items:flex-end';
    for (const st of ['full', 'partial', 'empty'] as const) {
      const vs = st === 'full' ? [0, 1, 2, 3] : [0];
      for (const v of vs) {
        const c = art.drawNode(k, st, v);
        const wT = Math.max(2, Math.ceil(c.width / TILE) + 1), hT = Math.max(2, Math.ceil(c.height / TILE) + 1);
        labelled(row, onGround(c, wT, hT, 2, k === 'rock' || k.includes('ore') ? T.ROCK : k === 'scrap_heap' ? T.DIRT : T.GRASS), `${k} ${st} ${v}`);
      }
    }
    sec.appendChild(row);
  }
  timing.nodes = performance.now() - t0;
}

// ------------------------------------------------------------------ structures
{
  const t0 = performance.now();
  const sec = section('structures', 'Structures: complete / complete + group colour / 30% / 70% (2x on dirt-grass)');
  const types = Object.values(STRUCTURES);
  for (const d of types) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;align-items:flex-end;padding:4px;border:1px solid #2a2f36;border-radius:4px';
    const variants: [string, Parameters<typeof art.drawStructure>[3]][] = [
      ['done', { complete: true, progress: 1, lit: d.id === 'campfire' || d.id === 'furnace', crop: d.id === 'farm_plot' ? 1 : undefined, frame: 0 }],
      ['group', { complete: true, progress: 1, lit: false, crop: d.id === 'farm_plot' ? 0.5 : undefined, color: '#3a7bd5', frame: 1 }],
      ['30%', { complete: false, progress: 0.3, frame: 0 }],
      ['70%', { complete: false, progress: 0.7, color: '#d5453a', frame: 0 }],
    ];
    for (const [lab, o] of variants) {
      const c = art.drawStructure(d.id, d.w, d.h, o);
      const wT = d.w + 1, hT = Math.ceil(c.height / TILE) + 1;
      const bg = backdrop(wT, hT, T.GRASS);
      const ctx = bg.getContext('2d')!;
      ctx.drawImage(c, 8, bg.height - 8 - c.height);
      labelled(row, scaled(bg, 2), `${d.id} ${lab}`);
    }
    sec.appendChild(row);
  }
  {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;align-items:flex-end';
    for (let f = 0; f < 4; f++) labelled(row, onGround(art.drawStructure('campfire', 1, 1, { complete: true, progress: 1, lit: true, frame: f }), 2, 3, 3), `fire f${f}`);
    labelled(row, onGround(art.drawStructure('campfire', 1, 1, { complete: true, progress: 1, lit: false }), 2, 3, 3), 'unlit');
    for (let f = 0; f < 4; f++) labelled(row, onGround(art.drawStructure('banner', 1, 1, { complete: true, progress: 1, color: '#c0392b', frame: f }), 2, 4, 3), `banner f${f}`);
    for (const cr of [-1, 0, 0.3, 0.6, 0.85, 1]) labelled(row, onGround(art.drawStructure('farm_plot', 3, 3, { complete: true, progress: 1, crop: cr }), 4, 4, 1), `crop ${cr}`);
    sec.appendChild(row);
  }
  {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;align-items:flex-end';
    for (let f = 0; f < 4; f++) labelled(row, onGround(art.drawStructure('furnace', 1, 2, { complete: true, progress: 1, lit: true, frame: f }), 2, 4, 3), `furnace lit f${f}`);
    labelled(row, onGround(art.drawStructure('furnace', 1, 2, { complete: true, progress: 1, lit: false }), 2, 4, 3), 'furnace unlit');
    for (let f = 0; f < 4; f++) labelled(row, onGround(art.drawStructure('auto_turret', 1, 1, { complete: true, progress: 1, color: '#3a7bd5', frame: f }), 2, 3, 3), `turret f${f}`);
    labelled(row, onGround(art.drawStructure('spike_trap', 1, 1, { complete: true, progress: 1 }), 2, 2, 3), 'spike trap');
    labelled(row, onGround(art.drawStructure('spike_trap', 1, 1, { complete: true, progress: 1 }), 2, 2, 3, T.DIRT), 'on dirt');
    labelled(row, onGround(art.drawStructure('rain_collector', 1, 1, { complete: true, progress: 1, color: '#c0392b' }), 2, 3, 3), 'rain collector');
    sec.appendChild(row);
  }
  timing.structures = performance.now() - t0;
}

// ------------------------------------------------------------------ items
{
  const sec = section('items', 'Item icons (3x), held items (3x), containers (3x), water glint');
  for (const id of ITEM_IDS) labelled(sec, scaled(art.drawItemIcon(id), 3, '#2c3238'), id);
  labelled(sec, scaled(art.drawItemIcon('unknown_thing'), 3, '#2c3238'), '?');
  for (const id of ITEM_IDS) {
    const c = art.drawHeldItem(id);
    if (c) labelled(sec, scaled(c, 3, '#41553a'), `held ${id}`);
  }
  labelled(sec, document.createElement('span'), `held berries -> ${art.drawHeldItem('berries') === null ? 'null' : 'NOT NULL'}`);
  for (const k of ['metal_locker', 'filing_cabinet', 'safe', 'wooden_crate', 'pallet', 'barrel', 'trash_bin', 'shelf', 'counter', 'desk', 'mystery']) {
    for (const e of [false, true]) labelled(sec, onGround(art.drawContainer(k, e), 2, 2, 3, T.FLOOR), `${k}${e ? ' (empty)' : ''}`);
  }
  for (let f = 0; f < 4; f++) labelled(sec, scaled(art.drawWaterGlint(f), 4, '#2f668f'), `glint ${f}`);
}

// ------------------------------------------------------------------ tiers
{
  const sec = section('tiers', 'Equipment by tier (4x): primitive / salvage / gunsmith / military, plus their held sprites in a hand-sized frame');
  const tiers: [string, string[]][] = [
    ['primitive', ['rock', 'axe', 'pickaxe', 'bone_club', 'bone_knife', 'torch', 'spear', 'bow', 'cloth_wraps', 'hide_hood', 'bone', 'animal_fat']],
    ['salvage', ['metal_axe', 'metal_pickaxe', 'machete', 'crossbow', 'pipe_pistol', 'pipe_shotgun', 'molotov', 'wooden_armor', 'scrap_armor', 'metal_helmet', 'winter_coat', 'pipes']],
    ['gunsmith', ['war_hammer', 'compound_bow', 'revolver', 'double_barrel', 'hunting_rifle', 'pipe_grenade', 'plate_armor', 'heavy_helmet', 'riot_helmet', 'binoculars', 'hq_metal', 'gears']],
    ['military', ['smg', 'assault_rifle', 'pump_shotgun', 'bolt_rifle', 'rocket_launcher', 'rockets', 'demolition_charge', 'chainsaw', 'jackhammer', 'electronics', 'gun_frame', 'rifle_rounds']],
  ];
  for (const [name, ids] of tiers) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;align-items:flex-end;width:100%';
    const lab = document.createElement('div'); lab.textContent = name; lab.style.cssText = 'width:80px;color:#f0e6cc'; row.appendChild(lab);
    for (const id of ids) labelled(row, scaled(art.drawItemIcon(id), 4, '#2c3238'), id);
    sec.appendChild(row);
  }
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:8px;align-items:flex-end;width:100%;flex-wrap:wrap';
  const ores = ['stone', 'metal_ore', 'sulfur_ore', 'hq_ore', 'metal', 'hq_metal', 'sulfur', 'charcoal', 'scrap', 'gunpowder', 'explosive_compound', 'low_grade_fuel'];
  for (const id of ores) labelled(row, scaled(art.drawItemIcon(id), 4, '#2c3238'), id);
  sec.appendChild(row);
}

// ------------------------------------------------------------------ armour overlays
function wornSheet(a: Appearance, items: string[]): HTMLCanvasElement {
  const body = art.drawCharacterSheet(a);
  const c = document.createElement('canvas');
  c.width = body.width; c.height = body.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(body, 0, 0);
  for (const it of items) { const ov = art.drawArmorSheet(it, a); if (ov) ctx.drawImage(ov, 0, 0); }
  return c;
}
{
  const sec = section('armor', 'Armour overlays on the full character sheet (2x): every frame / facing, body sheet + overlay sheet drawn with the same frame');
  const pairs: [string[], Appearance][] = [
    [['cloth_wraps', 'hide_hood'], looks[0]],
    [['leather_armor'], looks[1]],
    [['wooden_armor', 'metal_helmet'], looks[3]],
    [['scrap_armor', 'metal_helmet'], looks[2]],
    [['winter_coat', 'hide_hood'], looks[5]],
    [['riot_vest', 'riot_helmet'], looks[4]],
    [['plate_armor', 'heavy_helmet'], looks[6]],
    [['plate_armor'], looks[7]],
  ];
  for (const [items, a] of pairs) labelled(sec, scaled(wornSheet(a, items), 2, '#5d7f3d'), items.join(' + ') + ` (build ${a.build}, hair ${a.hairStyle}, acc ${a.accessory})`);
}
{
  const sec = section('armor-lineup', 'Armour lineup (2x): each armour on builds 0/1/2, idle down / left / right / up, and walk + attack frames');
  const all = [...ARMOR_BODY.map((b) => [b]), ...ARMOR_HEAD.map((h) => [h]), ['plate_armor', 'heavy_helmet'], ['scrap_armor', 'metal_helmet'], ['winter_coat', 'riot_helmet']];
  const frames: [number, number][] = [[0, 0], [1, 0], [2, 0], [3, 0], [0, 2], [1, 5], [2, 6], [0, 3]];
  const strip = document.createElement('canvas');
  strip.width = frames.length * 3 * CHAR_W; strip.height = all.length * CHAR_H;
  const ctx = strip.getContext('2d')!;
  all.forEach((items, i) => {
    for (let b = 0; b < 3; b++) {
      const a: Appearance = { skin: (i + b) % 6, hair: (i * 3 + b) % 8, hairStyle: (i + b * 2) % 6, shirt: (i * 5 + b) % 12, pants: (i + b) % 6, build: b, accessory: (i + b) % 4 };
      const sh = wornSheet(a, items);
      frames.forEach(([r, c], k) => ctx.drawImage(sh, c * CHAR_W, r * CHAR_H, CHAR_W, CHAR_H, (b * frames.length + k) * CHAR_W, i * CHAR_H, CHAR_W, CHAR_H));
    }
  });
  const bg = backdrop(Math.ceil(strip.width / TILE), Math.ceil(strip.height / TILE));
  const c2 = document.createElement('canvas'); c2.width = strip.width; c2.height = strip.height;
  const x2 = c2.getContext('2d')!; x2.drawImage(bg, 0, 0); x2.drawImage(strip, 0, 0);
  labelled(sec, scaled(c2, 2), all.map((x) => x.join('+')).join(' | '));
  void CHAR_COLS;
}
{
  const sec = section('armor-raw', 'Raw overlay sheets (2x, on grey) for wooden_armor, winter_coat, heavy_helmet, riot_helmet');
  for (const it of ['wooden_armor', 'winter_coat', 'heavy_helmet', 'riot_helmet']) labelled(sec, scaled(art.drawArmorSheet(it)!, 2, '#4a4e54'), it);
  labelled(sec, document.createTextNode(`unknown id -> ${art.drawArmorSheet('sword') === null ? 'null' : 'NOT NULL'}`) as unknown as HTMLElement, '');
}

// ------------------------------------------------------------------ expansion II
const NEW_IDS = ITEM_IDS.slice(ITEM_IDS.indexOf('rope'), ITEM_IDS.indexOf('blood_bag') + 1);
function iconRow(sec: HTMLElement, name: string, ids: string[], k = 4) {
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:8px;align-items:flex-end;width:100%;flex-wrap:wrap';
  const lab = document.createElement('div'); lab.textContent = name; lab.style.cssText = 'width:110px;color:#f0e6cc'; row.appendChild(lab);
  for (const id of ids) labelled(row, scaled(art.drawItemIcon(id), k, NEW_IDS.includes(id) ? '#2c3238' : '#3a3030'), id);
  sec.appendChild(row);
}
{
  const missing = missingIcons();
  const sec = section('expansion', `Expansion II icons (4x), grouped by tier / category. missingIcons() = [${missing.join(', ')}] (${missing.length})`);
  const tierNames = ['primitive', 'salvage', 'gunsmith', 'military'];
  const gear = NEW_IDS.filter((id) => ['weapon', 'tool', 'armor', 'attachment'].includes(ITEMS[id].category));
  for (let tr = 0; tr < 4; tr++) {
    const ids = gear.filter((id) => (ITEMS[id].tier ?? 1) === tr);
    iconRow(sec, `${tierNames[tr]} weapons`, ids.filter((id) => ITEMS[id].category === 'weapon'));
    iconRow(sec, `${tierNames[tr]} tools`, ids.filter((id) => ITEMS[id].category === 'tool' || ITEMS[id].category === 'attachment'));
    iconRow(sec, `${tierNames[tr]} armour`, ids.filter((id) => ITEMS[id].category === 'armor'));
  }
  const ammo = ['arrows', 'bone_arrows', 'fire_arrows', 'hv_arrows', 'shells', 'handmade_shells', 'slug_shells', 'bullets', 'hv_pistol_rounds', 'incendiary_pistol_rounds', 'rifle_rounds', 'incendiary_rifle_rounds', 'explosive_rifle_rounds', 'rockets', 'launcher_grenade', 'nails'];
  iconRow(sec, 'ammo (base in red)', ammo);
  iconRow(sec, 'materials', NEW_IDS.filter((id) => ITEMS[id].category === 'material'));
  iconRow(sec, 'valuables', NEW_IDS.filter((id) => ITEMS[id].category === 'valuable'));
  iconRow(sec, 'food & drink', NEW_IDS.filter((id) => ITEMS[id].category === 'food' || ITEMS[id].category === 'drink'));
  iconRow(sec, 'medical', NEW_IDS.filter((id) => ITEMS[id].category === 'medical'));
}
{
  const sec = section('expansion-held', 'Expansion II held sprites (4x) on grass: the canvas is centred on the hand (red dot); then in the hand of a figure (3x, placed and tilted as WorldScene does): idle right, attacking left, working down');
  const ids = NEW_IDS.filter((id) => art.drawHeldItem(id));
  for (const id of ids) {
    const h = art.drawHeldItem(id)!;
    const bg = backdrop(2, 2);
    const c = document.createElement('canvas'); c.width = 24; c.height = 24;
    const x = c.getContext('2d')!;
    x.drawImage(bg, 0, 0);
    x.drawImage(h, 12 - h.width / 2, 12 - h.height / 2);
    x.fillStyle = 'rgba(255,40,40,0.8)'; x.fillRect(12, 12, 1, 1);
    labelled(sec, scaled(c, 4), `${id}${h.width > 16 ? ' (20)' : ''}`);
  }
  const perRow = 18, poses = 3, cellH = CHAR_H + 2;
  const nRows = Math.ceil(ids.length / perRow);
  const strip = document.createElement('canvas');
  strip.width = perRow * CHAR_W; strip.height = nRows * poses * cellH + nRows * 6;
  const sx = strip.getContext('2d')!;
  sx.imageSmoothingEnabled = false;
  ids.forEach((id, i) => {
    const a = looks[i % looks.length];
    const sheet = art.drawCharacterSheet(a);
    const h = art.drawHeldItem(id)!;
    const gx = (i % perRow) * CHAR_W, gy = Math.floor(i / perRow) * (poses * cellH + 6);
    [[2, 0], [1, 5], [0, 3]].forEach(([row, col], k) => {
      const ox = gx, oy = gy + k * cellH;
      const fx = ox + CHAR_W / 2, fy = oy + CHAR_H - 2;
      const side = row === 1 ? -1 : 1;
      const draw = () => {
        sx.save();
        sx.translate(fx + side * 6, fy - 9);
        sx.rotate(side * 0.2);
        if (row === 1) sx.scale(-1, 1);
        sx.drawImage(h, -h.width / 2, -h.height / 2);
        sx.restore();
      };
      if (row === 3) draw();
      sx.drawImage(sheet, col * CHAR_W, row * CHAR_H, CHAR_W, CHAR_H, ox, oy, CHAR_W, CHAR_H);
      if (row !== 3) draw();
    });
  });
  const bg = backdrop(Math.ceil(strip.width / TILE), Math.ceil(strip.height / TILE));
  const c2 = document.createElement('canvas'); c2.width = strip.width; c2.height = strip.height;
  const x2 = c2.getContext('2d')!; x2.drawImage(bg, 0, 0); x2.drawImage(strip, 0, 0);
  const wrap = document.createElement('div'); wrap.style.cssText = 'width:100%';
  wrap.appendChild(scaled(c2, 3));
  sec.appendChild(wrap);
}
{
  const sec = section('expansion-armor', 'Expansion II armour on builds 0/1/2 (2x): idle down / left / right / up, walkA, attackA, attackB, workA');
  const NEW_BODY = ARMOR_BODY.filter((id) => NEW_IDS.includes(id));
  const NEW_HEAD = ARMOR_HEAD.filter((id) => NEW_IDS.includes(id));
  const all = [...NEW_BODY.map((b) => [b]), ...NEW_HEAD.map((h) => [h]), ['hazmat_suit', 'gas_mask'], ['tactical_vest', 'kevlar_helmet'], ['juggernaut_armor', 'bucket_helmet'], ['ghillie_suit', 'night_vision'], ['fur_cloak', 'bone_helmet']];
  const frames: [number, number][] = [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 5], [2, 6], [0, 3]];
  const strip = document.createElement('canvas');
  strip.width = frames.length * 3 * CHAR_W; strip.height = all.length * CHAR_H;
  const ctx = strip.getContext('2d')!;
  all.forEach((items, i) => {
    for (let b = 0; b < 3; b++) {
      const a: Appearance = { skin: (i + b) % 6, hair: (i * 3 + b) % 8, hairStyle: (i + b * 2) % 6, shirt: (i * 5 + b) % 12, pants: (i + b) % 6, build: b, accessory: (i + b) % 4 };
      const sh = wornSheet(a, items);
      frames.forEach(([r, c], k) => ctx.drawImage(sh, c * CHAR_W, r * CHAR_H, CHAR_W, CHAR_H, (b * frames.length + k) * CHAR_W, i * CHAR_H, CHAR_W, CHAR_H));
    }
  });
  const bg = backdrop(Math.ceil(strip.width / TILE), Math.ceil(strip.height / TILE));
  const c2 = document.createElement('canvas'); c2.width = strip.width; c2.height = strip.height;
  const x2 = c2.getContext('2d')!; x2.drawImage(bg, 0, 0); x2.drawImage(strip, 0, 0);
  labelled(sec, scaled(c2, 2), all.map((x) => x.join('+')).join(' | '));
  const pairs: [string[], Appearance][] = [
    [['hazmat_suit', 'gas_mask'], looks[2]],
    [['juggernaut_armor', 'kevlar_helmet'], looks[6]],
    [['ghillie_suit'], looks[1]],
    [['road_sign_vest', 'bucket_helmet'], looks[3]],
  ];
  for (const [items, a] of pairs) labelled(sec, scaled(wornSheet(a, items), 2, '#5d7f3d'), items.join(' + ') + ' (full sheet)');
}

// ------------------------------------------------------------------ terrain
function synthTerrain(W: number, H: number): Uint8Array {
  const t = new Uint8Array(W * H).fill(T.GRASS);
  const set = (x: number, y: number, v: number) => { if (x >= 0 && y >= 0 && x < W && y < H) t[y * W + x] = v; };
  // ocean on the left with sand beach
  for (let y = 0; y < H; y++) {
    const coast = 9 + Math.round(Math.sin(y * 0.45) * 2 + Math.sin(y * 0.17) * 2);
    for (let x = 0; x < coast; x++) set(x, y, x < coast - 6 ? T.DEEP_WATER : x < coast - 3 ? T.WATER : T.SHALLOW);
    for (let x = coast; x < coast + 3; x++) set(x, y, T.SAND);
  }
  // river running down with a bridge
  for (let y = 0; y < H; y++) {
    const rx = 30 + Math.round(Math.sin(y * 0.3) * 2);
    set(rx - 1, y, T.SHALLOW); set(rx, y, T.WATER); set(rx + 1, y, T.WATER); set(rx + 2, y, T.SHALLOW);
  }
  for (let x = 26; x < 36; x++) if ([T.WATER, T.SHALLOW].includes(t[20 * W + x])) set(x, 20, T.BRIDGE);
  // road
  for (let x = 12; x < W; x++) { if (t[20 * W + x] !== T.BRIDGE) { set(x, 20, T.ROAD); set(x, 21, T.ROAD); } }
  for (let x = 26; x < 36; x++) if (t[21 * W + x] === T.ROAD && ![T.WATER, T.SHALLOW].includes(t[19 * W + x])) { /* keep */ }
  // forest patch
  for (let y = 2; y < 15; y++) for (let x = 14; x < 27; x++) if ((x - 20) ** 2 / 40 + (y - 8) ** 2 / 30 < 1) set(x, y, T.FOREST);
  // dirt patch and farmland
  for (let y = 24; y < 30; y++) for (let x = 14; x < 22; x++) set(x, y, T.DIRT);
  for (let y = 25; y < 29; y++) for (let x = 15; x < 20; x++) set(x, y, T.FARMLAND);
  // rocky hills + mountain mass
  for (let y = 2; y < 18; y++) for (let x = 38; x < 60; x++) {
    const d = (x - 50) ** 2 / 70 + (y - 9) ** 2 / 40;
    if (d < 0.55) set(x, y, T.MOUNTAIN); else if (d < 1.1) set(x, y, T.ROCK);
  }
  // ruined building with floor and broken walls
  for (let y = 26; y < 35; y++) for (let x = 40; x < 52; x++) {
    const edge = y === 26 || y === 34 || x === 40 || x === 51;
    set(x, y, edge ? T.RUIN_WALL : T.FLOOR);
  }
  set(45, 34, T.FLOOR); set(46, 34, T.FLOOR); set(51, 30, T.FLOOR); set(40, 28, T.FLOOR); set(48, 26, T.FLOOR); set(49, 26, T.FLOOR);
  for (let x = 41; x < 46; x++) set(x, 30, T.RUIN_WALL);
  // sand dune and a pond
  for (let y = 30; y < 38; y++) for (let x = 24; x < 34; x++) if ((x - 29) ** 2 / 20 + (y - 34) ** 2 / 10 < 1) set(x, y, T.SAND);
  for (let y = 32; y < 36; y++) for (let x = 27; x < 31; x++) if ((x - 28.5) ** 2 / 3 + (y - 33.5) ** 2 / 2.2 < 1) set(x, y, T.WATER);
  // vertical bridge over a horizontal stream
  for (let x = 52; x < W; x++) { set(x, 23, T.WATER); set(x, 24, T.SHALLOW); }
  set(56, 23, T.BRIDGE); set(56, 24, T.BRIDGE); set(56, 22, T.ROAD); set(56, 25, T.ROAD);
  return t;
}

{
  const sec = section('terrain', 'Terrain sample 64x40 tiles (1x) with every terrain code');
  const W = 64, H = 40;
  const ter = synthTerrain(W, H);
  const c = document.createElement('canvas');
  c.width = W * TILE; c.height = H * TILE;
  const t0 = performance.now();
  art.renderTerrainChunk(c.getContext('2d')!, ter, W, H, 0, 0, W, H, 12345);
  timing.terrainSample = performance.now() - t0;
  sec.appendChild(c);
  const z = document.createElement('canvas');
  z.width = 28 * TILE * 2; z.height = 18 * TILE * 2;
  const zx = z.getContext('2d')!; zx.imageSmoothingEnabled = false;
  zx.drawImage(c, 26 * TILE, 18 * TILE, 28 * TILE, 18 * TILE, 0, 0, z.width, z.height);
  const sec2 = section('terrain-zoom', 'Terrain detail (2x): bridges, road, ruins, cliffs, pond');
  sec2.appendChild(z);
  const z2 = document.createElement('canvas');
  z2.width = 28 * TILE * 2; z2.height = 18 * TILE * 2;
  const zx2 = z2.getContext('2d')!; zx2.imageSmoothingEnabled = false;
  zx2.drawImage(c, 0, 0, 28 * TILE, 18 * TILE, 0, 0, z2.width, z2.height);
  sec2.appendChild(z2);

  // full world timing: 192x144 in 32x32 chunks
  const BW = 192, BH = 144;
  const big = new Uint8Array(BW * BH);
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) big[y * BW + x] = ter[(y % H) * W + (x % W)];
  const t1 = performance.now();
  for (let cy = 0; cy < BH / 32; cy++) for (let cx = 0; cx < BW / 32; cx++) {
    const cc = document.createElement('canvas'); cc.width = 32 * TILE; cc.height = 32 * TILE;
    art.renderTerrainChunk(cc.getContext('2d')!, big, BW, BH, cx * 32, cy * 32, 32, 32, 99);
  }
  timing.fullWorld192x144 = performance.now() - t1;
}

// ------------------------------------------------------------------ scene
{
  const sec = section('scene', 'Composite scene (2x): terrain + nodes + structures + survivors + animals');
  const W = 30, H = 18;
  const ter = new Uint8Array(W * H).fill(T.GRASS);
  for (let y = 0; y < H; y++) for (let x = 0; x < 5; x++) ter[y * W + x] = x < 2 ? T.WATER : x < 3 ? T.SHALLOW : T.SAND;
  for (let x = 5; x < W; x++) { ter[12 * W + x] = T.DIRT; }
  for (let y = 0; y < 6; y++) for (let x = 20; x < W; x++) ter[y * W + x] = y < 3 && x > 23 ? T.MOUNTAIN : T.ROCK;
  for (let y = 13; y < 17; y++) for (let x = 6; x < 10; x++) ter[y * W + x] = T.FARMLAND;
  const c = document.createElement('canvas'); c.width = W * TILE; c.height = H * TILE;
  const ctx = c.getContext('2d')!;
  art.renderTerrainChunk(ctx, ter, W, H, 0, 0, W, H, 5);
  type Item = { y: number; draw: () => void };
  const items: Item[] = [];
  const node = (k: string, x: number, y: number, v: number, st: 'full' | 'partial' | 'empty' = 'full') => {
    const s = art.drawNode(k, st, v);
    items.push({ y: (y + 1) * TILE - 2, draw: () => ctx.drawImage(s, x * TILE + 8 - s.width / 2, (y + 1) * TILE - s.height) });
  };
  const struct = (t: string, x: number, y: number, o: Parameters<typeof art.drawStructure>[3]) => {
    const d = STRUCTURES[t];
    const s = art.drawStructure(t, d.w, d.h, o);
    const flat = t === 'farm_plot' || t === 'meeting_area';
    items.push({ y: flat ? -1000 : (y + d.h) * TILE - 1, draw: () => ctx.drawImage(s, x * TILE, (y + d.h) * TILE - s.height) });
  };
  const person = (a: Appearance, x: number, y: number, row: number, col: number, held?: string, wear: string[] = []) => {
    const sh = wear.length ? wornSheet(a, wear) : art.drawCharacterSheet(a);
    items.push({
      y: y * TILE, draw: () => {
        ctx.drawImage(sh, col * CHAR_W, row * CHAR_H, CHAR_W, CHAR_H, x * TILE - CHAR_W / 2, y * TILE - (CHAR_H - 2), CHAR_W, CHAR_H);
        if (held) { const h = art.drawHeldItem(held); if (h) ctx.drawImage(h, x * TILE + 6 - h.width / 2, y * TILE - 9 - h.height / 2); }
      },
    });
  };
  const animal = (k: string, x: number, y: number, row: number) => {
    const sh = art.drawAnimalSheet(k);
    items.push({ y: y * TILE, draw: () => ctx.drawImage(sh, 0, row * 20, 20, 20, x * TILE - 10, y * TILE - 17, 20, 20) });
  };
  node('tree', 6, 2, 0); node('tree', 8, 1, 1); node('pine', 11, 2, 2); node('tree', 13, 4, 3); node('pine', 7, 5, 1);
  node('berry_bush', 10, 6, 0); node('herb', 12, 7, 1); node('rock', 21, 7, 0); node('ore', 23, 6, 2); node('wild_wheat', 26, 9, 1);
  node('scrap_heap', 27, 14, 0); node('tree', 4, 9, 2, 'empty'); node('berry_bush', 18, 15, 2, 'partial');
  struct('house', 14, 7, { complete: true, progress: 1, color: '#3a7bd5' });
  struct('campfire', 18, 10, { complete: true, progress: 1, lit: true, frame: 1 });
  struct('tent', 20, 9, { complete: true, progress: 1, color: '#3a7bd5' });
  struct('farm_plot', 6, 13, { complete: true, progress: 1, crop: 0.7 });
  struct('storage_chest', 13, 10, { complete: true, progress: 1, color: '#3a7bd5' });
  struct('well', 11, 9, { complete: true, progress: 1 });
  struct('banner', 17, 6, { complete: true, progress: 1, color: '#3a7bd5', frame: 2 });
  struct('workshop', 22, 13, { complete: false, progress: 0.55, color: '#3a7bd5' });
  struct('fence', 10, 13, { complete: true, progress: 1 }); struct('fence', 11, 13, { complete: true, progress: 1 });
  struct('watchtower', 26, 7, { complete: true, progress: 1, color: '#c0392b' });
  person(looks[0], 17.5, 11.6, 0, 0); person(looks[1], 19.3, 12, 1, 1); person(looks[2], 16.2, 12.3, 2, 3, 'hammer');
  person(looks[3], 9.5, 4.8, 1, 3, 'axe'); person(looks[4], 22.5, 9.5, 0, 7); person(looks[5], 12.5, 15.8, 3, 1);
  person(looks[6], 25, 16.6, 2, 5, 'spear'); person(looks[7], 8, 12.4, 0, 4, 'hoe');
  node('sulfur_ore', 24, 4, 1); node('hq_ore', 27, 5, 3); node('ore', 22, 4, 0, 'partial');
  struct('furnace', 15, 13, { complete: true, progress: 1, lit: true, frame: 2 });
  struct('auto_turret', 28, 10, { complete: true, progress: 1, color: '#c0392b', frame: 0 });
  struct('rain_collector', 12, 11, { complete: true, progress: 1 });
  struct('spike_trap', 26, 12, { complete: true, progress: 1 });
  person(looks[1], 21, 7.6, 2, 3, 'jackhammer', ['scrap_armor', 'metal_helmet']);
  person(looks[3], 24.5, 11.8, 1, 0, 'assault_rifle', ['plate_armor', 'heavy_helmet']);
  person(looks[5], 14, 14.6, 0, 0, 'torch', ['winter_coat', 'hide_hood']);
  person(looks[7], 6.5, 10.6, 2, 0, 'riot_shield', ['tactical_vest', 'kevlar_helmet']);
  person(looks[4], 19.5, 15.8, 1, 5, 'longsword', ['chainmail', 'bone_helmet']);
  person(looks[2], 4.5, 15.6, 2, 0, 'lantern', ['ghillie_suit', 'night_vision']);
  animal('deer', 3.5, 7, 1); animal('rabbit', 15, 3, 0); animal('wolf', 27.5, 16.8, 1); animal('boar', 24, 3.5, 2);
  items.sort((a, b) => a.y - b.y).forEach((i) => i.draw());
  sec.appendChild(scaled(c, 2));
}

const tm = document.createElement('pre');
tm.id = 'timing';
tm.textContent = JSON.stringify(timing, null, 1);
root.appendChild(tm);
window.__timing = timing;
window.__done = true;

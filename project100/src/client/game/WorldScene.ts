import Phaser from 'phaser';
import { store, type Overlay } from '../store';
import { art } from './art';
import { TILE, CHAR_W, CHAR_H, CHAR_COLS, CHAR_ROWS, ANIMAL_FRAME, ANIMAL_COLS } from './art/contract';
import { STRUCTURES } from '../../shared/catalog';
import { FLAG_BLEEDING, FLAG_FALLBACK, FLAG_FIGHTING, FLAG_LEADER, FLAG_PENDING, FLAG_SURRENDERED, FLAG_HIDDEN, FLAG_TALKING, type AgentFrame } from '../../shared/protocol';
import { T } from '../../shared/catalog';
import { directorHold } from '../ui/Broadcast';
import { Atlas } from './atlas';

const CHUNK = 32;
const FLAT = new Set(['farm_plot', 'meeting_area']);

/** Shared camera info for the React minimap. */
export const cameraView = { x: 0, y: 0, w: 0, h: 0, zoom: 1 };
export const sceneRef: { scene: WorldScene | null } = { scene: null };

interface AgentSprite {
  sheetKey: string;
  c: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Image;
  held: Phaser.GameObjects.Image;
  armor: Phaser.GameObjects.Image;
  helm: Phaser.GameObjects.Image;
  shield: Phaser.GameObjects.Image;
  shieldKey: string;
  armorKey: string;
  helmKey: string;
  marker: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  status: Phaser.GameObjects.Text;
  x: number; y: number; tx: number; ty: number;
  /** recent server positions (world tick, pixels) for smooth playback */
  hist: Sample[];
  px: number; py: number;
  frame: AgentFrame;
  heldKey: string;
  markerKey: string;
}

/** A stable, readable colour per conversation, so you can tell which bubbles belong together. */
const CONV_COLOURS = [0xe8834a, 0x4aa3e8, 0x5bc46a, 0xc46ad8, 0xe8c24a, 0x4ad8c8, 0xe85a7a, 0x8a9ae8];
function convColour(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return CONV_COLOURS[h % CONV_COLOURS.length];
}

export class WorldScene extends Phaser.Scene {
  private chunkImages: Phaser.GameObjects.Image[] = [];
  private nodeSprites = new Map<number, Phaser.GameObjects.Image>();
  private structSprites = new Map<string, { img: Phaser.GameObjects.Image; key: string; label?: Phaser.GameObjects.Text }>();
  private containerSprites = new Map<string, Phaser.GameObjects.Image>();
  private corpseSprites = new Map<string, Phaser.GameObjects.Image>();
  private agentSprites = new Map<string, AgentSprite>();
  private animalSprites = new Map<string, { img: Phaser.GameObjects.Image; x: number; y: number; hist: Sample[] }>();
  // playback clock in world ticks: runs ~1/3 s behind the newest snapshot and interpolates between
  // snapshots, so late or bunched-up network updates never show as jumps (entity interpolation)
  private latestTick = -1;
  private latestAt = 0;
  private tickRate = 0.004; // world ticks per ms (4/s at 1x)
  private renderTick = -1;
  private animalTick = -1;
  /** recent gaps between snapshots (ms): the playback delay grows when the network is uneven */
  private gaps: number[] = [];
  private delayMs = 330;

  /** Advances the playback clock; returns true when this frame carries a newer world step. */
  private advanceClock(frame: { tick: number; at: number }, dt: number): boolean {
    let fresh = false;
    if (frame.tick !== this.latestTick) {
      fresh = true;
      if (this.latestTick >= 0 && frame.tick > this.latestTick) {
        const gap = Math.max(1, frame.at - this.latestAt);
        const r = (frame.tick - this.latestTick) / gap;
        this.tickRate = this.tickRate * 0.8 + Math.min(r, 0.2) * 0.2;
        this.gaps.push(gap); if (this.gaps.length > 24) this.gaps.shift();
        const sorted = [...this.gaps].sort((x, y) => x - y);
        const p90 = sorted[Math.floor(sorted.length * 0.9)] ?? 250;
        const want = Math.max(330, Math.min(900, p90 * 1.3 + 60));
        this.delayMs += (want - this.delayMs) * (want > this.delayMs ? 0.5 : 0.05); // grow fast, shrink slowly
      }
      if (frame.tick < this.latestTick || this.renderTick < 0 || frame.tick - this.renderTick > 240) this.renderTick = frame.tick;
      this.latestTick = frame.tick; this.latestAt = frame.at;
    }
    const step = Math.min(dt, 100);
    const delay = Math.max(1, this.tickRate * this.delayMs);
    this.renderTick += this.tickRate * step;
    this.renderTick += (this.latestTick - delay - this.renderTick) * Math.min(1, step / 500);
    if (this.renderTick > this.latestTick) this.renderTick = this.latestTick;
    return fresh;
  }
  private bubbles = new Map<string, Phaser.GameObjects.Text>();
  private overlay!: Phaser.GameObjects.Graphics;
  private overlayTexts: Phaser.GameObjects.Text[] = [];
  private night!: Phaser.GameObjects.RenderTexture;
  private lightImg!: Phaser.GameObjects.Image;
  private fog!: Phaser.GameObjects.Rectangle;
  private rain!: Phaser.GameObjects.Particles.ParticleEmitter;
  private glints: Phaser.GameObjects.Image[] = [];
  private atlas!: Atlas;
  private cullKey = '';
  private cullAt = 0;
  private snow!: Phaser.GameObjects.Particles.ParticleEmitter;
  private winterTint!: Phaser.GameObjects.Rectangle;
  private smokeLayer!: Phaser.GameObjects.Graphics;
  private lockIcons = new Map<string, Phaser.GameObjects.Text>();
  private fxLayer!: Phaser.GameObjects.Graphics;
  private selRing!: Phaser.GameObjects.Graphics;
  private versions = { world: -1, nodes: -1, struct: -1 };
  private lastOverlay = 0;
  private overlayKey = '';
  private drag: { x: number; y: number; sx: number; sy: number; moved: boolean } | null = null;
  private lastFocus = 0;
  private animClock = 0;
  private lastFxIndex = 0;
  private perception: { agentId: string; explored: Uint8Array | null; at: number } | null = null;

  constructor() { super('world'); }

  create() {
    sceneRef.scene = this;
    (window as any).__p100scene = this;
    this.cameras.main.setBackgroundColor('#0d1b2a');
    this.atlas = new Atlas(this);
    this.makeBaseTextures();
    this.overlay = this.add.graphics().setDepth(2_000_000);
    this.fxLayer = this.add.graphics().setDepth(1_500_000);
    this.selRing = this.add.graphics().setDepth(5);
    const width = Math.max(16, this.scale.width), height = Math.max(16, this.scale.height);
    this.night = this.add.renderTexture(0, 0, width, height).setScrollFactor(0).setOrigin(0).setDepth(1_800_000);
    this.lightImg = this.make.image({ x: 0, y: 0, key: 'light', add: false });
    this.fog = this.add.rectangle(0, 0, width, height, 0xc8d0d8, 0).setScrollFactor(0).setOrigin(0).setDepth(1_790_000);
    this.rain = this.add.particles(0, 0, 'raindrop', {
      x: { min: 0, max: width }, y: -20, lifespan: 700, speedY: { min: 520, max: 680 }, speedX: { min: -90, max: -60 },
      quantity: 3, frequency: 20, alpha: { start: 0.55, end: 0.2 }, emitting: false,
    }).setScrollFactor(0).setDepth(1_850_000);
    this.snow = this.add.particles(0, 0, 'snowflake', {
      x: { min: 0, max: width }, y: -10, lifespan: 4200, speedY: { min: 40, max: 90 }, speedX: { min: -30, max: 20 },
      quantity: 2, frequency: 60, alpha: { start: 0.95, end: 0.4 }, scale: { min: 1, max: 2.2 }, emitting: false,
    }).setScrollFactor(0).setDepth(1_850_001);
    this.winterTint = this.add.rectangle(0, 0, width, height, 0xdfe8f2, 0).setScrollFactor(0).setOrigin(0).setDepth(1_780_000);
    this.smokeLayer = this.add.graphics().setDepth(1_400_000);
    for (let i = 0; i < 70; i++) this.glints.push(this.img(0, 0, 'glint0').setVisible(false).setDepth(-900).setAlpha(0.8));
    this.scale.on('resize', (s: Phaser.Structs.Size) => {
      if (s.width < 16 || s.height < 16) return;
      this.night.resize(s.width, s.height);
      this.fog.setSize(s.width, s.height);
      this.winterTint.setSize(s.width, s.height);
      (this.rain as any).setConfig?.({});
    });
    this.setupInput();
  }

  private makeBaseTextures() {
    const light = document.createElement('canvas');
    light.width = light.height = 128;
    const g = light.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.45, 'rgba(255,255,255,0.75)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    this.textures.addCanvas('light', light);
    const drop = document.createElement('canvas'); drop.width = 1; drop.height = 7;
    const dg = drop.getContext('2d')!; dg.fillStyle = 'rgba(190,210,255,0.9)'; dg.fillRect(0, 0, 1, 7);
    this.textures.addCanvas('raindrop', drop);
    const flake = document.createElement('canvas'); flake.width = flake.height = 3;
    const fg = flake.getContext('2d')!; fg.fillStyle = 'rgba(255,255,255,0.95)'; fg.fillRect(1, 0, 1, 3); fg.fillRect(0, 1, 3, 1);
    this.textures.addCanvas('snowflake', flake);
    for (let f = 0; f < 4; f++) this.tex('glint' + f, () => art.drawWaterGlint(f));
  }

  /** Generated images live in a shared atlas (see atlas.ts): `key` names an image, not a texture. */
  private tex(key: string, make: () => HTMLCanvasElement): string {
    return this.atlas.has(key) ? key : this.atlas.add(key, make());
  }

  private sheet(key: string, make: () => HTMLCanvasElement, fw: number, fh: number, cols: number, rows: number): string {
    return this.atlas.has(key) ? key : this.atlas.add(key, make(), { fw, fh, cols, rows });
  }

  /** A new image showing atlas image `key` (or cell `sub` of sheet `key`). */
  private img(x: number, y: number, key: string, sub?: string) {
    return this.add.image(x, y, this.atlas.page(key), this.atlas.frame(key, sub));
  }

  /** Point an existing image at atlas image `key` (or cell `sub`), only when it changes. */
  private show(img: Phaser.GameObjects.Image, key: string, sub?: string) {
    const page = this.atlas.page(key), fr = this.atlas.frame(key, sub);
    if (img.texture.key !== page) img.setTexture(page, fr);
    else if (img.frame.name !== fr) img.setFrame(fr);
    return img;
  }

  // ------------------------------------------------------------------ input

  private setupInput() {
    const cam = this.cameras.main;
    this.input.addPointer(1); // second finger for pinch-zoom
    // Screen -> world maths done directly: Phaser only refreshes the camera matrix when it renders,
    // so getWorldPoint() right after setZoom() returns stale values and the zoom drifts.
    const worldAt = (sx: number, sy: number, zoom = cam.zoom) => ({ x: cam.scrollX + cam.width / 2 + (sx - cam.width / 2) / zoom, y: cam.scrollY + cam.height / 2 + (sy - cam.height / 2) / zoom });
    /** Zoom to `zoom` keeping world point (wx, wy) under screen point (sx, sy). */
    const zoomAround = (zoom: number, wx: number, wy: number, sx: number, sy: number) => {
      const z = Phaser.Math.Clamp(zoom, 0.35, 6);
      cam.setZoom(z);
      cam.setScroll(wx - cam.width / 2 - (sx - cam.width / 2) / z, wy - cam.height / 2 - (sy - cam.height / 2) / z);
    };
    let pinch: { d: number; zoom: number; wx: number; wy: number } | null = null;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const p1 = this.input.pointer1, p2 = this.input.pointer2;
      if (p1.isDown && p2.isDown) {
        const w = worldAt((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
        pinch = { d: Math.max(10, Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y)), zoom: cam.zoom, wx: w.x, wy: w.y };
        this.focusTarget = null;
        store.set({ follow: false });
        this.drag = null;
        return;
      }
      this.drag = { x: p.x, y: p.y, sx: cam.scrollX, sy: cam.scrollY, moved: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const p1 = this.input.pointer1, p2 = this.input.pointer2;
      if (pinch && p1.isDown && p2.isDown) {
        // the spot that was between your fingers stays between your fingers (zoom and two-finger pan)
        const d = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y);
        zoomAround(pinch.zoom * (d / pinch.d), pinch.wx, pinch.wy, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
        directorHold.until = performance.now() + 20000;
        return;
      }
      if (!this.drag || !p.isDown) { this.hoverAt(p); return; }
      const dx = p.x - this.drag.x, dy = p.y - this.drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) { this.drag.moved = true; store.set({ follow: false }); directorHold.until = performance.now() + 20000; }
      if (this.drag.moved) cam.setScroll(this.drag.sx - dx / cam.zoom, this.drag.sy - dy / cam.zoom);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (pinch) {
        pinch = null;
        // one finger still down: carry on panning with it rather than freezing (never treated as a tap)
        const rest = [this.input.pointer1, this.input.pointer2].find((q) => q.isDown && q !== p);
        this.drag = rest ? { x: rest.x, y: rest.y, sx: cam.scrollX, sy: cam.scrollY, moved: true } : null;
        return;
      }
      if (this.drag && !this.drag.moved) this.pick(p.worldX, p.worldY, p.event instanceof MouseEvent && p.event.detail >= 2);
      this.drag = null;
    });
    this.input.on('gameout', () => { if (store.get().hover) store.set({ hover: null }); });
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const w = worldAt(p.x, p.y);
      this.focusTarget = null;
      zoomAround(cam.zoom * (dy > 0 ? 0.87 : 1.15), w.x, w.y, p.x, p.y);
    });
    const keys = this.input.keyboard?.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,F,ESC') as Record<string, Phaser.Input.Keyboard.Key> | undefined;
    if (keys) {
      keys.F.on('down', () => { const s = store.get(); if (s.selected) store.set({ follow: !s.follow }); });
      keys.ESC.on('down', () => store.set({ selected: null, follow: false }));
      this.events.on('update', (_t: number, dt: number) => {
        const sp = (dt / 1000) * 500 / cam.zoom;
        if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
        let mx = 0, my = 0;
        if (keys.A.isDown || keys.LEFT.isDown) mx -= sp;
        if (keys.D.isDown || keys.RIGHT.isDown) mx += sp;
        if (keys.W.isDown || keys.UP.isDown) my -= sp;
        if (keys.S.isDown || keys.DOWN.isDown) my += sp;
        if (mx || my) { cam.scrollX += mx; cam.scrollY += my; store.set({ follow: false }); }
      });
    }
  }

  /** Updates which survivor is under the mouse (for the hover card). Touch screens have no hover. */
  private hoverAt(p: Phaser.Input.Pointer) {
    if (this.sys.game.device.input.touch && !(p.event instanceof MouseEvent)) return;
    let best: string | null = null, bd = 14 / Math.min(1, this.cameras.main.zoom / 2);
    for (const [id, a] of this.agentSprites) {
      const d = Math.hypot(a.x - p.worldX, a.y - 10 - p.worldY);
      if (d < bd) { bd = d; best = id; }
    }
    const h = store.get().hover;
    if (!best) { if (h) store.set({ hover: null }); return; }
    if (!h || h.id !== best || Math.abs(h.x - p.x) + Math.abs(h.y - p.y) > 6) store.set({ hover: { id: best, x: p.x, y: p.y } });
  }

  private pick(wx: number, wy: number, dbl: boolean) {
    let best: string | null = null, bd = 18 / Math.min(1, this.cameras.main.zoom / 2) + (this.sys.game.device.input.touch ? 6 : 0);
    for (const [id, a] of this.agentSprites) {
      const d = Math.hypot(a.x - wx, a.y - 10 - wy);
      if (d < bd) { bd = d; best = id; }
    }
    if (best) store.set({ selected: best, follow: dbl ? true : store.get().follow && store.get().selected === best });
    else store.set({ selected: null, follow: false });
  }

  private focusTarget: { x: number; y: number; t: number } | null = null;
  focusOn(x: number, y: number) { this.focusTarget = { x: x * TILE, y: y * TILE, t: 0 }; }

  // ------------------------------------------------------------------ main update

  private lastDt = 16;

  update(time: number, dt: number) {
    const s = store.get();
    this.animClock = time;
    this.lastDt = Math.min(dt, 100);
    if (s.worldVersion !== this.versions.world) this.buildWorld();
    if (!s.world) return;
    if (s.nodesVersion !== this.versions.nodes) this.syncNodes();
    if (s.structVersion !== this.versions.struct) this.syncStructures();
    this.updateAgents(dt);
    this.updateAnimals(dt);
    this.updateBubbles();
    this.updateFx();
    this.updateCampfires(time);
    this.updateCamera();
    this.updateLighting();
    this.updateGlints(time);
    this.updateSmoke(time);
    if (time - this.lastOverlay > 900 || this.overlayKey !== [...s.overlays].join(',') + s.selected) { this.lastOverlay = time; this.overlayKey = [...s.overlays].join(',') + s.selected; this.drawOverlays(); }
    if (s.focusTile && s.focusTile.at !== this.lastFocus) { this.lastFocus = s.focusTile.at; this.focusOn(s.focusTile.x, s.focusTile.y); }
    const cam = this.cameras.main;
    this.cull(time);
    this.atlas.flush();
    cameraView.x = cam.worldView.x / TILE; cameraView.y = cam.worldView.y / TILE; cameraView.w = cam.worldView.width / TILE; cameraView.h = cam.worldView.height / TILE; cameraView.zoom = cam.zoom;
  }

  /**
   * Skip drawing anything outside the screen. Uses the camera filter rather than `visible`, so it
   * never fights the code that shows and hides things for other reasons.
   */
  private cull(time: number) {
    const cam = this.cameras.main;
    // the camera's own worldView is only refreshed at render time, so work it out from scroll and zoom
    const vw = cam.width / cam.zoom, vh = cam.height / cam.zoom;
    const L = cam.scrollX + cam.width / 2 - vw / 2, T = cam.scrollY + cam.height / 2 - vh / 2;
    const R = L + vw, B = T + vh;
    const key = `${Math.round(L)},${Math.round(T)},${Math.round(vw)},${Math.round(vh)}`;
    if (key === this.cullKey && time - this.cullAt < 250) return;
    this.cullKey = key; this.cullAt = time;
    const m = 24, id = cam.id;
    const img = (o: Phaser.GameObjects.Image | Phaser.GameObjects.Text) => {
      const w = o.displayWidth, h = o.displayHeight;
      const x0 = o.x - o.originX * w, y0 = o.y - o.originY * h;
      const on = x0 + w > L - m && x0 < R + m && y0 + h > T - m && y0 < B + m;
      o.cameraFilter = on ? 0 : id;
    };
    for (const o of this.nodeSprites.values()) img(o);
    for (const o of this.containerSprites.values()) img(o);
    for (const o of this.corpseSprites.values()) img(o);
    for (const r of this.structSprites.values()) { img(r.img); if (r.label) img(r.label); }
    for (const o of this.lockIcons.values()) img(o);
    for (const o of this.chunkImages) img(o);
    for (const r of this.animalSprites.values()) img(r.img);
    for (const a of this.agentSprites.values()) {
      const on = a.c.x > L - 40 && a.c.x < R + 40 && a.c.y > T - 20 && a.c.y < B + 60;
      a.c.cameraFilter = on ? 0 : id;
    }
  }

  private buildWorld() {
    const s = store.get();
    this.versions.world = s.worldVersion;
    for (const c of this.chunkImages) c.destroy();
    this.chunkImages = [];
    for (const m of [this.nodeSprites, this.containerSprites, this.corpseSprites]) { for (const v of m.values()) v.destroy(); m.clear(); }
    for (const v of this.structSprites.values()) { v.img.destroy(); v.label?.destroy(); }
    this.structSprites.clear();
    for (const a of this.agentSprites.values()) a.c.destroy();
    this.agentSprites.clear();
    for (const a of this.animalSprites.values()) a.img.destroy();
    this.animalSprites.clear();
    this.versions.nodes = -1; this.versions.struct = -1;
    if (!s.world || !s.terrain) return;
    const { width, height, seed } = s.world;
    let seedNum = 0; for (const ch of seed) seedNum = (seedNum * 31 + ch.charCodeAt(0)) >>> 0;
    for (let cy = 0; cy < Math.ceil(height / CHUNK); cy++) for (let cx = 0; cx < Math.ceil(width / CHUNK); cx++) {
      const tw = Math.min(CHUNK, width - cx * CHUNK), th = Math.min(CHUNK, height - cy * CHUNK);
      const canvas = document.createElement('canvas');
      canvas.width = tw * TILE; canvas.height = th * TILE;
      art.renderTerrainChunk(canvas.getContext('2d')!, s.terrain, width, height, cx * CHUNK, cy * CHUNK, tw, th, seedNum);
      const key = `chunk_${s.experimentId}_${cx}_${cy}_${s.worldVersion}`;
      if (this.textures.exists(key)) this.textures.remove(key);
      this.textures.addCanvas(key, canvas);
      this.chunkImages.push(this.add.image(cx * CHUNK * TILE, cy * CHUNK * TILE, key).setOrigin(0).setDepth(-1000));
    }
    const cam = this.cameras.main;
    cam.setBounds(-200, -200, width * TILE + 400, height * TILE + 400);
    cam.setZoom(2);
    cam.centerOn((width * TILE) / 2, (height * TILE) / 2);
  }

  private syncNodes() {
    const s = store.get();
    this.versions.nodes = s.nodesVersion;
    for (const n of s.nodes.values()) {
      const state = n.a >= Math.max(1, n.m * 0.6) ? 'full' : n.a >= 1 ? 'partial' : 'empty';
      const variant = n.id % 4;
      const key = this.tex(`node_${n.k}_${state}_${variant}`, () => art.drawNode(n.k, state, variant));
      let img = this.nodeSprites.get(n.id);
      if (!img) {
        img = this.img(n.x * TILE + 8, n.y * TILE + 16, key).setOrigin(0.5, 1).setDepth((n.y + 1) * TILE - 2);
        this.nodeSprites.set(n.id, img);
      } else this.show(img, key);
    }
  }

  private syncStructures() {
    const s = store.get();
    this.versions.struct = s.structVersion;
    const seen = new Set<string>();
    for (const st of s.structures) {
      seen.add(st.id);
      const color = st.group ? s.groupMap.get(st.group)?.color : undefined;
      const prog = st.complete ? 4 : Math.floor(st.progress * 4);
      const crop = st.crop === undefined ? '' : st.crop < 0 ? 'e' : Math.min(4, Math.floor(st.crop * 4));
      const key = `st_${st.type}_${st.complete ? 1 : 0}_${prog}_${st.lit ? 1 : 0}_${crop}_${color ?? ''}_0`;
      this.tex(key, () => art.drawStructure(st.type, st.w, st.h, { complete: st.complete, progress: st.progress, lit: st.lit, crop: st.crop, color, frame: 0 }));
      let rec = this.structSprites.get(st.id);
      const depth = FLAT.has(st.type) ? -500 + st.y : (st.y + st.h) * TILE - 1;
      if (!rec) {
        const img = this.img(st.x * TILE, (st.y + st.h) * TILE, key).setOrigin(0, 1).setDepth(depth);
        img.setData('struct', st);
        rec = { img, key };
        this.structSprites.set(st.id, rec);
      } else if (rec.key !== key) { this.show(rec.img, key); rec.key = key; }
      rec.img.setData('struct', st);
      rec.img.setData('baseKey', key.slice(0, -2));
      rec.img.setAlpha(st.hp < st.maxHp * 0.35 && st.complete ? 0.8 : 1);
      // reinforced tiers: stone reads cooler grey, metal reads steel blue
      if (st.tier === 2) rec.img.setTint(0xb4c6dc); else if (st.tier === 1) rec.img.setTint(0xc9c9cf); else rec.img.clearTint();
      const lockIcon = this.lockIcons.get(st.id);
      if (st.locked) {
        const li = lockIcon ?? this.add.text(0, 0, '🔒', { fontSize: '9px' }).setOrigin(0.5, 1).setDepth(1_200_001).setResolution(2);
        li.setPosition(st.x * TILE + st.w * TILE - 4, (st.y + st.h) * TILE - 2);
        this.lockIcons.set(st.id, li);
      } else if (lockIcon) { lockIcon.destroy(); this.lockIcons.delete(st.id); }
      if (st.label && (st.type === 'banner' || st.type === 'grave')) {
        if (!rec.label) rec.label = this.add.text(0, 0, '', { fontFamily: 'Inter, system-ui, sans-serif', fontSize: '11px', color: '#f4ead5', stroke: '#1a1410', strokeThickness: 3 }).setOrigin(0.5, 1).setDepth(1_200_000).setResolution(2);
        rec.label.setText(st.label).setPosition(st.x * TILE + st.w * 8, st.y * TILE - 18);
      }
    }
    for (const [id, rec] of this.structSprites) if (!seen.has(id)) { rec.img.destroy(); rec.label?.destroy(); this.structSprites.delete(id); this.lockIcons.get(id)?.destroy(); this.lockIcons.delete(id); }
    // containers
    const cseen = new Set<string>();
    for (const c of s.containers) {
      cseen.add(c.id);
      const key = this.tex(`cont_${c.kind}_${c.empty ? 1 : 0}`, () => art.drawContainer(c.kind, c.empty));
      let img = this.containerSprites.get(c.id);
      if (!img) { img = this.img(c.x * TILE + 8, c.y * TILE + 16, key).setOrigin(0.5, 1).setDepth((c.y + 1) * TILE - 3); this.containerSprites.set(c.id, img); }
      else this.show(img, key);
    }
    for (const [id, img] of this.containerSprites) if (!cseen.has(id)) { img.destroy(); this.containerSprites.delete(id); }
    // corpses
    const kseen = new Set<string>();
    for (const c of s.corpses) {
      kseen.add(c.id);
      if (this.corpseSprites.has(c.id)) continue;
      const ag = s.agentMap.get(c.agentId);
      const sheetKey = this.charSheet(c.agentId, ag?.appearance);
      const img = this.img(c.x * TILE, c.y * TILE + 2, sheetKey, '0_8').setOrigin(0.5, (CHAR_H - 4) / CHAR_H).setDepth(c.y * TILE - 4);
      this.corpseSprites.set(c.id, img);
    }
    for (const [id, img] of this.corpseSprites) if (!kseen.has(id)) { img.destroy(); this.corpseSprites.delete(id); }
  }

  private updateCampfires(time: number) {
    const frame = Math.floor(time / 140) % 4;
    for (const rec of this.structSprites.values()) {
      const st = rec.img.getData('struct');
      if (!st || !(((st.type === 'campfire' || st.type === 'furnace') && st.lit) || ((st.type === 'banner' || st.type === 'auto_turret' || st.type === 'engineering_bench') && st.complete))) continue;
      const color = st.group ? store.get().groupMap.get(st.group)?.color : undefined;
      const base = rec.img.getData('baseKey') as string;
      const key = `${base}_${frame}`;
      this.tex(key, () => art.drawStructure(st.type, st.w, st.h, { complete: st.complete, progress: st.progress, lit: st.lit, crop: st.crop, color, frame }));
      this.show(rec.img, key);
    }
  }

  /** Armour overlay sheet key, or '' when the art module has no overlay for that item. */
  private armorSheet(item: string, ap?: any): string {
    // the overlay is fitted to build, hair style and cap, so cache per appearance
    const key = `armor_${item}_${ap ? `${ap.build}${ap.hairStyle}${ap.accessory}` : 'x'}`;
    if (this.atlas.has(key)) return key;
    if (this.noArmorArt.has(item)) return '';
    const cnv = art.drawArmorSheet(item, ap) ?? null;
    if (!cnv) { this.noArmorArt.add(item); return ''; }
    return this.sheet(key, () => cnv, CHAR_W, CHAR_H, CHAR_COLS, CHAR_ROWS);
  }
  private noArmorArt = new Set<string>();

  private charSheet(id: string, appearance: any): string {
    const ap = appearance ?? { skin: 1, hair: 1, hairStyle: 0, shirt: 0, pants: 0, build: 1, accessory: 0 };
    const k = `char_${ap.skin}${ap.hair}${ap.hairStyle}_${ap.shirt}_${ap.pants}${ap.build}${ap.accessory}`;
    void id;
    return this.sheet(k, () => art.drawCharacterSheet(ap), CHAR_W, CHAR_H, CHAR_COLS, CHAR_ROWS);
  }

  // ------------------------------------------------------------------ agents

  private updateAgents(dt: number) {
    const s = store.get();
    const frame = s.frame;
    if (!frame) return;
    const seen = new Set<string>();
    const fresh = this.advanceClock(frame, dt);
    for (const f of frame.agents) {
      seen.add(f.id);
      let a = this.agentSprites.get(f.id);
      const summary = s.agentMap.get(f.id);
      if (!a) {
        const sheetKey = this.charSheet(f.id, summary?.appearance);
        const body = this.img(0, 0, sheetKey, '0_0').setOrigin(0.5, (CHAR_H - 2) / CHAR_H);
        const held = this.add.image(0, 0, '__DEFAULT').setVisible(false);
        const armor = this.add.image(0, 0, '__DEFAULT').setOrigin(0.5, (CHAR_H - 2) / CHAR_H).setVisible(false);
        const helm = this.add.image(0, 0, '__DEFAULT').setOrigin(0.5, (CHAR_H - 2) / CHAR_H).setVisible(false);
        const shield = this.add.image(0, 0, '__DEFAULT').setVisible(false);
        const marker = this.add.graphics();
        const label = this.add.text(0, 0, summary?.name ?? f.id, { fontFamily: 'Inter, system-ui, sans-serif', fontSize: '10px', color: '#ffffff', stroke: '#101418', strokeThickness: 3 }).setOrigin(0.5, 1).setResolution(2);
        const status = this.add.text(0, 0, '', { fontFamily: 'Inter, system-ui, sans-serif', fontSize: '11px', color: '#ffe08a', stroke: '#101418', strokeThickness: 3 }).setOrigin(0.5, 1).setResolution(2);
        const c = this.add.container(f.x * TILE, f.y * TILE, [marker, body, armor, helm, shield, held, label, status]);
        a = { sheetKey, c, body, held, armor, helm, shield, shieldKey: '', armorKey: '', helmKey: '', marker, label, status, x: f.x * TILE, y: f.y * TILE, tx: f.x * TILE, ty: f.y * TILE, hist: [], px: f.x * TILE, py: f.y * TILE, frame: f, heldKey: '', markerKey: '' };
        this.agentSprites.set(f.id, a);
      }
      a.frame = f;
      if (fresh) pushSample(a.hist, frame.tick, f.x * TILE, f.y * TILE);
      a.tx = f.x * TILE; a.ty = f.y * TILE;
      a.px = a.x; a.py = a.y;
      const pos = sampleAt(a.hist, this.renderTick);
      a.x = pos.x; a.y = pos.y;
      const moving = Math.hypot(a.x - a.px, a.y - a.py) > 0.004 * dt || Math.hypot(a.tx - a.x, a.ty - a.y) > 2;
      const anim = f.a === 'walk' || (moving && f.a !== 'sleep' && f.a !== 'attack' && f.a !== 'work' && f.a !== 'build') ? 'walk' : f.a;
      const t = this.animClock;
      let col = 0, row = f.f;
      if (anim === 'walk') col = 1 + (Math.floor(t / 160 + a.x * 0.01) % 2);
      else if (anim === 'work' || anim === 'build' || anim === 'eat') col = 3 + (Math.floor(t / 260) % 2);
      else if (anim === 'attack') col = 5 + (Math.floor(t / 130) % 2);
      else if (anim === 'sleep') { col = 7; row = 0; }
      this.show(a.body, a.sheetKey, `${row}_${col}`);
      const alpha = f.s && (f.s & FLAG_HIDDEN) ? 0.62 : 1;
      if (a.c.alpha !== alpha) a.c.setAlpha(alpha);
      const bob = anim === 'idle' || anim === 'talk' ? Math.round(Math.sin(t / 420 + a.x) * 0.6) : 0;
      a.body.y = bob;
      // worn armour: overlay sheets share the body's frame layout
      for (const [img, item, keyProp] of [[a.armor, f.ar, 'armorKey'], [a.helm, f.hd, 'helmKey']] as const) {
        const want = item ? this.armorSheet(item, s.agentMap.get(f.id)?.appearance) : '';
        if (want !== a[keyProp]) { a[keyProp] = want; img.setVisible(!!want); }
        if (want) { this.show(img, want, `${row}_${col}`); img.y = bob; }
      }
      // held item
      const heldItem = anim === 'sleep' ? undefined : f.w;
      const hk = heldItem ? `held_${heldItem}` : '';
      if (hk !== a.heldKey) {
        a.heldKey = hk;
        const cnv = heldItem ? art.drawHeldItem(heldItem) : null;
        if (cnv) { this.tex(hk, () => cnv); this.show(a.held, hk).setVisible(true); } else a.held.setVisible(false);
      }
      if (a.held.visible) {
        const swing = anim === 'work' || anim === 'build' ? Math.sin(t / 90) * 0.9 : anim === 'attack' ? Math.sin(t / 60) * 1.1 : 0;
        const side = f.f === 1 ? -1 : 1;
        a.held.setPosition(side * 6, -9 + bob).setFlipX(f.f === 1).setRotation(side * (0.2 + swing)).setDepth(0);
        a.c.sendToBack(a.marker);
        if (f.f === 3) a.c.moveDown(a.held); else a.c.bringToTop(a.held);
      }
      // shield in the off hand: no swing, opposite side to the weapon, behind the body when facing away
      const shk = anim === 'sleep' || !f.sh ? '' : `held_${f.sh}`;
      if (shk !== a.shieldKey) {
        a.shieldKey = shk;
        const cnv = shk ? art.drawHeldItem(f.sh!) : null;
        if (cnv) { this.tex(shk, () => cnv); this.show(a.shield, shk).setVisible(true); } else a.shield.setVisible(false);
      }
      if (a.shield.visible) {
        const side = f.f === 1 ? -1 : 1;
        a.shield.setPosition(-side * 6, -8 + bob).setFlipX(f.f === 1);
        if (f.f === 3) a.c.moveBelow(a.shield, a.body); else a.c.moveAbove(a.shield, a.helm);
      }
      // group marker + leader crown
      const group = f.g ? s.groupMap.get(f.g) : undefined;
      const hb = s.overlays.has('health') && (f.h < 99 || s.selected === f.id) ? Math.round(f.h / 4) : -1;
      const mk = `${group?.color ?? ''}_${f.s && (f.s & FLAG_LEADER) ? 1 : 0}_${s.selected === f.id ? 1 : 0}_${hb}`;
      if (mk !== a.markerKey) {
        a.markerKey = mk;
        a.marker.clear();
        if (s.selected === f.id) { a.marker.lineStyle(1.5, 0xffe08a, 1).strokeEllipse(0, 0, 18, 8); }
        if (hb >= 0) {
          const w = 16, hp = Math.max(0, Math.min(1, f.h / 100));
          const col = hp > 0.6 ? (document.documentElement.classList.contains('cb') ? 0x4aa3ff : 0x5bd17a) : hp > 0.3 ? 0xf2b84b : (document.documentElement.classList.contains('cb') ? 0xff8c1a : 0xef5b5b);
          a.marker.fillStyle(0x0b1016, 0.85).fillRect(-w / 2 - 1, -30, w + 2, 4);
          a.marker.fillStyle(col, 1).fillRect(-w / 2, -29, Math.max(1, Math.round(w * hp)), 2);
        }
        if (group) {
          const col = Phaser.Display.Color.HexStringToColor(group.color).color;
          a.marker.fillStyle(col, 0.9).fillEllipse(0, 0, 14, 5);
          if (f.s && (f.s & FLAG_LEADER)) {
            a.marker.fillStyle(0xffd54a, 1).fillRect(-3, -27, 7, 3).fillRect(-3, -29, 1, 2).fillRect(0, -30, 1, 3).fillRect(3, -29, 1, 2);
          }
        }
      }
      // status
      let st = '';
      if (f.s) {
        if (f.s & FLAG_SURRENDERED) st = '🏳';
        else if (f.s & FLAG_FIGHTING) st = '⚔';
        else if (f.s & FLAG_PENDING) st = '…';
        else if (f.s & FLAG_TALKING) st = '💬';
        else if (f.s & FLAG_HIDDEN) st = '🌿';
        if (f.s & FLAG_BLEEDING) st += '🩸';
        if (f.s & FLAG_FALLBACK) st += 'ⓣ';
      }
      if (a.status.text !== st) a.status.setText(st);
      const sel = s.selected === f.id;
      const labels = s.overlays.has('labels');
      const zoom = this.cameras.main.zoom;
      a.label.setVisible(sel || (labels && zoom >= 1.6));
      const lift = a.markerKey.endsWith('_-1') ? 0 : 6; // room for the health bar
      a.label.setScale(1 / zoom * 1.6).setPosition(0, -25 - lift);
      a.status.setScale(1 / zoom * 1.6).setPosition(0, a.label.visible ? -25 - lift - 12 / zoom * 1.6 : -25 - lift);
      if (summary && a.label.text !== summary.name) a.label.setText(summary.name);
      const lc = sel ? '#ffe08a' : '#ffffff';
      if (a.label.style.color !== lc) a.label.setColor(lc); // setColor redraws and re-uploads the text: only when it changes
      a.c.setPosition(Math.round(a.x * 2) / 2, Math.round(a.y * 2) / 2);
      const d = a.y + (anim === 'sleep' ? -6 : 0);
      if (a.c.depth !== d) a.c.setDepth(d); // any depth change re-sorts the whole scene
    }
    for (const [id, a] of this.agentSprites) if (!seen.has(id)) { a.c.destroy(); this.agentSprites.delete(id); }
    // selection ring for followed agent drawn via marker; nothing else
  }

  private updateAnimals(dt: number) {
    const s = store.get();
    if (!s.frame) return;
    const seen = new Set<string>();
    const fresh = s.frame.tick !== this.animalTick;
    this.animalTick = s.frame.tick;
    for (const an of s.frame.animals) {
      seen.add(an.id);
      let r = this.animalSprites.get(an.id);
      const key = this.sheet(`animal_${an.k}`, () => art.drawAnimalSheet(an.k), ANIMAL_FRAME, ANIMAL_FRAME, ANIMAL_COLS, 4);
      if (!r) { r = { img: this.img(an.x * TILE, an.y * TILE, key, '0_0').setOrigin(0.5, 0.85), x: an.x * TILE, y: an.y * TILE, hist: [] }; this.animalSprites.set(an.id, r); }
      if (fresh || !r.hist.length) pushSample(r.hist, s.frame.tick, an.x * TILE, an.y * TILE);
      const px = r.x, py = r.y;
      const pos = sampleAt(r.hist, this.renderTick);
      r.x = pos.x; r.y = pos.y;
      const moving = Math.hypot(r.x - px, r.y - py) > 0.02 || an.a === 'walk';
      const col = an.a === 'attack' ? 3 : moving ? 1 + (Math.floor(this.animClock / 150) % 2) : 0;
      this.show(r.img, key, `${an.f}_${col}`).setPosition(r.x, r.y);
      if (r.img.depth !== r.y) r.img.setDepth(r.y);
    }
    for (const [id, r] of this.animalSprites) if (!seen.has(id)) { r.img.destroy(); this.animalSprites.delete(id); }
  }

  private bubbleLines?: Phaser.GameObjects.Graphics;

  /**
   * Speech and thought bubbles laid out so they never overlap: the most important bubbles are
   * placed first (the selected person, then the newest), each later one moves up out of the way,
   * and a thin line ties a moved bubble back to its speaker. Each bubble starts with the speaker's
   * name so it still reads correctly when it has moved. The Talk feed has the full history.
   */
  private updateBubbles() {
    const s = store.get();
    const now = performance.now();
    const cam = this.cameras.main;
    const zoom = cam.zoom;
    const view = cam.worldView;
    if (!this.bubbleLines) this.bubbleLines = this.add.graphics().setDepth(1_899_999);
    const lines = this.bubbleLines;
    lines.clear();
    const maxShown = cam.width < 600 ? 5 : 9;
    type Cand = { key: string; sp: (typeof s.speech)[number]; a: AgentSprite; pri: number };
    const cands: Cand[] = [];
    for (const sp of s.speech) {
      if (sp.until < now || sp.from > now) continue; // queued lines wait their turn
      if (sp.kind === 'think' && !(s.showThoughts || s.selected === sp.agentId)) continue;
      // zoomed far out, a crowd of bubbles hides the map: only the selected person keeps theirs
      if (zoom < 0.9 && s.selected !== sp.agentId && !s.showThoughts) continue;
      const a = this.agentSprites.get(sp.agentId);
      if (!a) continue;
      if (a.x < view.x - 40 || a.x > view.right + 40 || a.y < view.y - 20 || a.y > view.bottom + 200) continue;
      const key = sp.agentId + sp.kind;
      const other = cands.findIndex((c) => c.key === key);
      if (other >= 0) { if (cands[other].sp.from <= sp.from) continue; cands.splice(other, 1); }
      const inTalk = s.selected && (sp.agentId === s.selected || sp.to === s.selected);
      cands.push({ key, sp, a, pri: (s.selected === sp.agentId ? 2e9 : inTalk ? 1e9 : 0) + (sp.kind === 'say' ? 1e6 : 0) + sp.until });
    }
    cands.sort((p, q) => q.pri - p.pri);
    const shown = cands.slice(0, maxShown);
    const active = new Set(shown.map((c) => c.key));
    for (const [k, b] of this.bubbles) if (!active.has(k)) { b.destroy(); this.bubbles.delete(k); }
    const narrow = cam.width < 600; // phones: smaller, shorter bubbles; the Talk tab has the full text
    const sc = Math.max(0.4, (narrow ? 1.0 : 1.4) / zoom);
    const maxChars = narrow ? 90 : 140;
    const placed: { l: number; r: number; t: number; b: number }[] = [];
    const gap = 3 * sc;
    for (const { key, sp, a } of shown) {
      let b = this.bubbles.get(key);
      const name = s.agentMap.get(sp.agentId)?.name ?? '';
      const toName = sp.to ? s.agentMap.get(sp.to)?.name ?? null : null;
      const body = sp.text.length > maxChars ? sp.text.slice(0, maxChars - 2).replace(/\s+\S*$/, '') + '…' : sp.text;
      // first line says who is talking to whom; the words follow underneath
      const head = sp.kind === 'think' ? `💭 ${name} thinks` : toName ? `${name} → ${toName}` : `${name} (to anyone nearby)`;
      const text = `${head}\n${body}`;
      const col = sp.kind === 'think' ? 0x9fb3e0 : convColour(sp.conv ?? [sp.agentId, sp.to ?? ''].sort().join('|'));
      const fresh = !b;
      if (!b) {
        b = this.add.text(0, 0, '', {
          fontFamily: 'Inter, system-ui, sans-serif', fontSize: '11px', color: sp.kind === 'think' ? '#c9d6ff' : '#1d1a16',
          backgroundColor: sp.kind === 'think' ? 'rgba(20,28,48,0.9)' : 'rgba(250,245,232,0.96)', padding: { x: 6, y: 4 }, wordWrap: { width: narrow ? 150 : 170 },
        }).setOrigin(0.5, 1).setDepth(1_900_000).setResolution(2);
        this.bubbles.set(key, b);
      }
      if (b.text !== text) b.setText(text);
      b.setScale(sc);
      const w = b.width * sc, h = b.height * sc;
      const labelLift = a.label.visible ? 14 / zoom * 1.6 : 0;
      const ax = a.x, ay = a.y - 29 - labelLift;
      // move up past anything already placed that it would cover
      let bottom = ay;
      for (let guard = 0; guard < 12; guard++) {
        const hit = placed.find((r) => ax - w / 2 < r.r + gap && ax + w / 2 > r.l - gap && bottom - h < r.b + gap && bottom > r.t - gap);
        if (!hit) break;
        bottom = hit.t - gap;
      }
      placed.push({ l: ax - w / 2, r: ax + w / 2, t: bottom - h, b: bottom });
      const y = fresh ? bottom : b.y + (bottom - b.y) * 0.35; // ease, so bubbles do not jump about
      b.setPosition(ax, y);
      const alpha = Math.min(1, (sp.until - now) / 600, (now - sp.from) / 250);
      b.setAlpha(alpha);
      // a coloured frame: every line of the same conversation shares a colour
      lines.lineStyle(Math.max(1.5, 2 * sc), col, alpha).strokeRect(ax - w / 2, y - h, w, h);
      if (ay - y > 6 * sc) lines.lineStyle(Math.max(1, sc), col, 0.8 * alpha).lineBetween(ax, y, ax, ay);
      // and a dashed line on the ground from the speaker to the person addressed
      const tgt = sp.to ? this.agentSprites.get(sp.to) : undefined;
      if (tgt && sp.kind === 'say') {
        const x0 = a.x, y0 = a.y - 12, x1 = tgt.x, y1 = tgt.y - 12, len = Math.hypot(x1 - x0, y1 - y0);
        if (len > 6 && len < 400) {
          lines.lineStyle(Math.max(1, 1.5 / zoom * 1.4), col, 0.7 * alpha);
          const dash = 5 / zoom * 1.4, n = Math.floor(len / (dash * 2));
          for (let k = 0; k < n; k++) {
            const t0 = (k * 2 * dash) / len, t1 = Math.min(1, (k * 2 * dash + dash) / len);
            lines.lineBetween(x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0, x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1);
          }
          lines.fillStyle(col, 0.9 * alpha).fillCircle(x1, y1, 2.5 / zoom * 1.4);
        }
      }
    }
  }

  private updateFx() {
    const s = store.get();
    const now = performance.now();
    this.fxLayer.clear();
    // smoke clouds and flares
    for (const z of s.frame?.zones ?? []) {
      const cx = z.x * TILE, cy = z.y * TILE, R = z.r * TILE, fade = Math.min(1, z.left / 6);
      if (z.k === 'smoke') {
        for (let i = 0; i < 18; i++) {
          const ang = i * 2.39996 + this.animClock / (2600 + i * 90), rr = R * (0.25 + ((i * 37) % 70) / 100);
          const px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr * 0.75 - 6;
          this.fxLayer.fillStyle(i % 3 ? 0xc9ccd1 : 0xa7abb2, 0.55 * fade).fillCircle(px, py, R * 0.32 + (i % 4) * 2);
        }
      } else {
        const pulse = 0.85 + Math.sin(this.animClock / 60) * 0.15;
        this.fxLayer.fillStyle(0xff5a3c, 0.12 * fade * pulse).fillCircle(cx, cy, R * 0.9);
        this.fxLayer.fillStyle(0xff8a5c, 0.25 * fade).fillCircle(cx, cy, 6);
        this.fxLayer.fillStyle(0xfff0e0, fade).fillRect(cx - 1.5, cy - 1.5, 3, 3);
        for (let i = 0; i < 4; i++) this.fxLayer.fillStyle(0xd0d0d0, 0.35 * fade).fillCircle(cx + Math.sin(this.animClock / 300 + i) * 3, cy - 6 - i * 5 - (this.animClock / 40 % 5), 2 + i);
      }
    }
    for (const f of s.fx) {
      const age = now - f.t;
      if (age > 700) continue;
      const p = age / 700;
      if ((f.kind === 'arrow' || f.kind === 'bullet') && f.x2 !== undefined && f.y2 !== undefined) {
        const q = Math.min(1, age / (f.kind === 'bullet' ? 90 : 220));
        const x = (f.x + (f.x2 - f.x) * q) * TILE, y = (f.y + (f.y2 - f.y) * q) * TILE - 10;
        const dx = (f.x2 - f.x), dy = (f.y2 - f.y), len = Math.hypot(dx, dy) || 1;
        if (q < 1) {
          this.fxLayer.lineStyle(f.kind === 'bullet' ? 1.5 : 1.2, f.kind === 'bullet' ? 0xfff1a0 : 0xd9c08a, 1);
          this.fxLayer.lineBetween(x - (dx / len) * (f.kind === 'bullet' ? 10 : 6), y - (dy / len) * (f.kind === 'bullet' ? 10 : 6), x, y);
        }
      } else if ((f.kind === 'throw' || f.kind === 'rocket') && f.x2 !== undefined && f.y2 !== undefined) {
        const dur = f.kind === 'rocket' ? 260 : 420;
        const q = Math.min(1, age / dur);
        if (q < 1) {
          const x = (f.x + (f.x2 - f.x) * q) * TILE, y0 = (f.y + (f.y2 - f.y) * q) * TILE - 10;
          const arc = f.kind === 'throw' ? Math.sin(q * Math.PI) * 18 : 0;
          if (f.kind === 'rocket') {
            for (let i = 1; i <= 6; i++) {
              const qq = Math.max(0, q - i * 0.04);
              this.fxLayer.fillStyle(0xbfbfbf, 0.5 - i * 0.07).fillCircle((f.x + (f.x2 - f.x) * qq) * TILE, (f.y + (f.y2 - f.y) * qq) * TILE - 10, 2 + i * 0.6);
            }
            this.fxLayer.fillStyle(0xffb347, 1).fillCircle(x, y0, 2.5);
          } else {
            this.fxLayer.fillStyle(0x3a2a1a, 1).fillRect(x - 1.5, y0 - arc - 1.5, 3, 3);
            this.fxLayer.fillStyle(0xffa640, 0.9).fillRect(x - 0.5, y0 - arc - 3, 1, 2);
          }
        }
      } else if (f.kind === 'fire') {
        const life = Math.min(1, age / 700);
        for (let i = 0; i < 14; i++) {
          const ang = i * 0.9 + f.t * 0.001, rr = (6 + (i % 5) * 5) * (0.6 + life * 0.6);
          const fx = f.x * TILE + Math.cos(ang) * rr, fy = f.y * TILE + Math.sin(ang) * rr * 0.6 - life * 8 - (i % 3) * 3;
          this.fxLayer.fillStyle(i % 3 === 0 ? 0xfff0a0 : i % 3 === 1 ? 0xff8a1a : 0xd9401a, 0.9 * (1 - life)).fillRect(fx - 2, fy - 2, 4, 5);
        }
      } else if (f.kind === 'hit') {
        this.fxLayer.fillStyle(0xff4a3d, 1 - p);
        for (let i = 0; i < 5; i++) {
          const ang = i * 1.256 + f.t;
          this.fxLayer.fillRect(f.x * TILE + Math.cos(ang) * p * 10, f.y * TILE - 10 + Math.sin(ang) * p * 10, 2, 2);
        }
      } else if (f.kind === 'explosion') {
        const r = 6 + p * 46;
        this.fxLayer.fillStyle(0xfff3b0, 0.85 * (1 - p)).fillCircle(f.x * TILE, f.y * TILE, r * 0.45);
        this.fxLayer.fillStyle(0xff7a1a, 0.6 * (1 - p)).fillCircle(f.x * TILE, f.y * TILE, r * 0.75);
        this.fxLayer.lineStyle(3, 0x4a4a4a, 0.7 * (1 - p)).strokeCircle(f.x * TILE, f.y * TILE, r);
        if (age < 40 && !document.documentElement.classList.contains('reduce-motion')) this.cameras.main.shake(260, 0.006);
      } else if (f.kind === 'death') {
        this.fxLayer.fillStyle(0xdddddd, 0.6 * (1 - p));
        this.fxLayer.fillCircle(f.x * TILE, f.y * TILE - 6 - p * 14, 4 + p * 10);
      }
    }
    void this.lastFxIndex;
  }

  private updateCamera() {
    const s = store.get();
    if (this.focusTarget) {
      const cam = this.cameras.main;
      const f = this.focusTarget;
      const cx = cam.scrollX + cam.width / 2, cy = cam.scrollY + cam.height / 2;
      cam.setScroll(cam.scrollX + (f.x - cx) * 0.2, cam.scrollY + (f.y - cy) * 0.2);
      if (++f.t > 40 || Math.hypot(f.x - cx, f.y - cy) < 2) { cam.centerOn(f.x, f.y); this.focusTarget = null; }
      return; // a requested focus wins over follow until it arrives
    }
    if (s.follow && s.selected) {
      const a = this.agentSprites.get(s.selected);
      if (a) {
        const cam = this.cameras.main;
        const cx = cam.scrollX + cam.width / 2, cy = cam.scrollY + cam.height / 2;
        const k = 1 - Math.exp(-this.lastDt / 140); // frame-rate independent smoothing
        cam.setScroll(cam.scrollX + (a.x - cx) * k, cam.scrollY + (a.y - cy) * k);
      }
    }
  }

  /**
   * Screen-fixed layers (night, fog, winter tint, rain, snow) still get the camera zoom applied
   * around the screen centre, so they would shrink when zoomed out and leave a lit rectangle.
   * Counter-scale them so they always cover exactly the screen.
   */
  private fitToScreen(o: Phaser.GameObjects.Components.Transform) {
    const cam = this.cameras.main;
    const z = cam.zoom, cx = cam.width / 2, cy = cam.height / 2;
    o.setScale(1 / z);
    o.setPosition(cx - cx / z, cy - cy / z);
  }

  private updateLighting() {
    const s = store.get();
    const dark = s.stats?.darkness ?? 0;
    const weather = s.stats?.weather ?? 'clear';
    const cam = this.cameras.main;
    for (const o of [this.night, this.fog, this.winterTint, this.rain, this.snow] as unknown as Phaser.GameObjects.Components.Transform[]) this.fitToScreen(o);
    const dim = Math.min(0.66, dark * 0.58 + (weather === 'storm' ? 0.28 : weather === 'rain' ? 0.14 : weather === 'cloudy' ? 0.08 : 0));
    this.night.clear();
    if (dim > 0.01) {
      this.night.fill(0x0b1430, dim);
      const lights: [number, number, number][] = [];
      for (const rec of this.structSprites.values()) {
        const st = rec.img.getData('struct');
        if (st?.type === 'campfire' && st.lit) lights.push([st.x * TILE + 8, st.y * TILE + 8, 95 + Math.sin(this.animClock / 120 + st.x) * 5]);
        else if (st?.type === 'furnace' && st.lit) lights.push([st.x * TILE + 8, st.y * TILE + 20, 55 + Math.sin(this.animClock / 90 + st.x) * 4]);
        else if (st?.type === 'house' && st.complete && dark > 0.4) lights.push([st.x * TILE + 24, st.y * TILE + 30, 40]);
        else if (st?.type === 'watchtower' && st.complete && dark > 0.4) lights.push([st.x * TILE + 16, st.y * TILE - 8, 50]);
      }
      if (s.selected) { const a = this.agentSprites.get(s.selected); if (a) lights.push([a.x, a.y - 8, 34]); }
      for (const z of s.frame?.zones ?? []) if (z.k === 'flare') lights.push([z.x * TILE, z.y * TILE, z.r * TILE * 1.6 * Math.min(1, z.left / 6)]);
      for (const a of this.agentSprites.values()) if ((a.frame.w === 'torch' || a.frame.w === 'lantern' || a.frame.w === 'flashlight' || a.frame.w === 'flare') && a.frame.a !== 'sleep') lights.push([a.x, a.y - 10, 58 + Math.sin(this.animClock / 70 + a.x) * 4]);
      for (const [x, y, r] of lights) {
        const sx = (x - cam.worldView.x) * cam.zoom, sy = (y - cam.worldView.y) * cam.zoom;
        const rr = r * cam.zoom;
        if (sx < -rr || sy < -rr || sx > cam.width + rr || sy > cam.height + rr) continue;
        this.lightImg.setScale((rr * 2) / 128);
        this.night.erase(this.lightImg, sx, sy);
      }
    }
    this.fog.setFillStyle(0xc8d0d8, weather === 'fog' ? 0.32 : 0);
    const season = s.stats?.season?.season;
    this.winterTint.setFillStyle(0xe4ecf5, season === 'winter' ? 0.3 : season === 'autumn' ? 0.0 : 0);
    const snowing = season === 'winter' && !!s.stats?.running;
    if (snowing !== this.snow.emitting) { if (snowing) this.snow.start(); else this.snow.stop(); }
    if (snowing) { (this.snow as any).ops.x.end = cam.width + 60; this.snow.setQuantity(weather === 'storm' ? 9 : 5); }
    const raining = weather === 'rain' || weather === 'storm';
    if (raining !== this.rain.emitting) { if (raining) this.rain.start(); else this.rain.stop(); }
    if (raining) { this.rain.setQuantity(weather === 'storm' ? 7 : 3); (this.rain as any).ops.x.start = 0; (this.rain as any).ops.x.end = cam.width + 120; }
    if (weather === 'storm' && Math.random() < 0.0015) cam.flash(140, 220, 230, 255);
  }

  /** Red smoke columns rising from unopened supply drops, visible from afar. */
  private updateSmoke(time: number) {
    const g = this.smokeLayer;
    g.clear();
    for (const c of store.get().containers) {
      if (!c.drop || c.empty) continue;
      const bx = c.x * TILE + 8, by = c.y * TILE + 4;
      for (let i = 0; i < 22; i++) {
        const life = ((time / 3000) + i / 22) % 1;
        const y = by - life * 210, x = bx + Math.sin(time / 650 + i * 1.7) * (3 + life * 22) + life * 14;
        g.fillStyle(i % 4 === 0 ? 0x9a2a22 : i % 3 ? 0xe0392b : 0xff6b4a, 0.85 * (1 - life) ** 0.8).fillCircle(x, y, 4 + life * 13);
      }
      const pulse = 0.6 + Math.sin(time / 160) * 0.4;
      g.fillStyle(0xffd9c2, 0.9 * pulse).fillCircle(bx, by + 2, 3);
    }
  }

  private updateGlints(time: number) {
    const s = store.get();
    if (!s.terrain || !s.world) return;
    const cam = this.cameras.main;
    const v = cam.worldView;
    const frame = Math.floor(time / 180) % 4;
    for (let i = 0; i < this.glints.length; i++) {
      const g = this.glints[i];
      const life = (time / 1000 + i * 0.37) % 2.4;
      if (life < 0.05 || !g.visible) {
        // relocate onto a random visible water tile
        for (let tries = 0; tries < 6; tries++) {
          const x = Math.floor((v.x + Math.random() * v.width) / TILE), y = Math.floor((v.y + Math.random() * v.height) / TILE);
          if (x < 0 || y < 0 || x >= s.world.width || y >= s.world.height) continue;
          const t = s.terrain[y * s.world.width + x];
          if (t === T.WATER || t === T.DEEP_WATER || t === T.SHALLOW) { g.setPosition(x * TILE + 4 + Math.random() * 8, y * TILE + 4 + Math.random() * 8).setVisible(true); break; }
        }
      }
      this.show(g, 'glint' + ((frame + i) % 4));
      g.setAlpha(Math.sin((life / 2.4) * Math.PI) * 0.85);
    }
  }

  // ------------------------------------------------------------------ overlays

  setPerception(agentId: string, explored: Uint8Array | null) { this.perception = { agentId, explored, at: performance.now() }; this.lastOverlay = 0; }

  private drawOverlays() {
    const s = store.get();
    const g = this.overlay;
    g.clear();
    for (const t of this.overlayTexts) t.destroy();
    this.overlayTexts = [];
    if (!s.world) return;
    const on = (o: Overlay) => s.overlays.has(o);
    const zoom = this.cameras.main.zoom;
    const text = (x: number, y: number, str: string, color = '#ffffff', size = 12) => {
      const t = this.add.text(x, y, str, { fontFamily: 'Inter, system-ui, sans-serif', fontSize: `${size}px`, color, stroke: '#0b0f14', strokeThickness: 4, fontStyle: '600' }).setOrigin(0.5).setDepth(2_000_001).setResolution(2).setScale(1.3 / zoom);
      this.overlayTexts.push(t);
    };
    if (on('territory') && s.territory) {
      const { w, cell, owners } = s.territory;
      owners.forEach((gid, i) => {
        if (!gid) return;
        const grp = s.groupMap.get(gid);
        if (!grp) return;
        const col = Phaser.Display.Color.HexStringToColor(grp.color).color;
        const x = (i % w) * cell * TILE, y = Math.floor(i / w) * cell * TILE;
        g.fillStyle(col, 0.22).fillRect(x, y, cell * TILE, cell * TILE);
        // borders where owner changes
        const right = (i % w) < w - 1 ? owners[i + 1] : null, down = owners[i + w] ?? null;
        g.lineStyle(2, col, 0.8);
        if (right !== gid) g.lineBetween(x + cell * TILE, y, x + cell * TILE, y + cell * TILE);
        if (down !== gid) g.lineBetween(x, y + cell * TILE, x + cell * TILE, y + cell * TILE);
        const left = (i % w) > 0 ? owners[i - 1] : null, up = owners[i - w] ?? null;
        if (left !== gid) g.lineBetween(x, y, x, y + cell * TILE);
        if (up !== gid) g.lineBetween(x, y, x + cell * TILE, y);
      });
    }
    if (on('population') && s.frame) {
      const cell = 8, cols = Math.ceil(s.world.width / cell);
      const counts = new Map<number, number>();
      for (const a of s.frame.agents) { const k = Math.floor(a.y / cell) * cols + Math.floor(a.x / cell); counts.set(k, (counts.get(k) ?? 0) + 1); }
      for (const [k, n] of counts) g.fillStyle(0xff7043, Math.min(0.65, 0.15 + n * 0.1)).fillRect((k % cols) * cell * TILE, Math.floor(k / cols) * cell * TILE, cell * TILE, cell * TILE);
    }
    if (on('resources')) {
      const colors: Record<string, number> = { berry_bush: 0xe53950, herb: 0x7ee081, wild_wheat: 0xf5d061, rock: 0xb0bec5, ore: 0xff9f43, scrap_heap: 0x8d6e63, tree: 0x2e7d32, pine: 0x1b5e20 };
      for (const n of s.nodes.values()) {
        if (n.k === 'tree' || n.k === 'pine') continue;
        g.fillStyle(colors[n.k] ?? 0xffffff, n.a >= 1 ? 0.9 : 0.25).fillCircle(n.x * TILE + 8, n.y * TILE + 8, 4);
      }
      for (const c of s.containers) if (!c.empty) g.lineStyle(2, 0x64b5f6, 0.9).strokeRect(c.x * TILE + 2, c.y * TILE + 2, 12, 12);
    }
    if (on('destinations') && s.frame) {
      g.lineStyle(1, 0x80deea, 0.5);
      for (const a of s.frame.agents) if (a.tx !== undefined && a.ty !== undefined) { g.lineBetween(a.x * TILE, a.y * TILE, a.tx * TILE + 8, a.ty * TILE + 8); g.fillStyle(0x80deea, 0.7).fillCircle(a.tx * TILE + 8, a.ty * TILE + 8, 2); }
    }
    if (on('construction')) {
      for (const st of s.structures) if (!st.complete) { g.lineStyle(2, 0xffca28, 0.9).strokeRect(st.x * TILE - 2, st.y * TILE - 2, st.w * TILE + 4, st.h * TILE + 4); }
    }
    const recent = s.events.filter((e) => s.stats && s.stats.tick - e.tick < 1440 * 2);
    if (on('combat')) for (const e of recent) if ((e.type === 'attack' || e.type === 'death' && e.data?.killer) && e.x !== undefined) g.fillStyle(0xff1744, 0.35).fillCircle(e.x * TILE, e.y! * TILE, 22);
    if (on('deaths')) for (const e of recent) if (e.type === 'death' && e.x !== undefined) { g.fillStyle(0x000000, 0.6).fillCircle(e.x * TILE, e.y! * TILE, 7); text(e.x * TILE, e.y! * TILE - 1, '✝', '#e0e0e0', 12); }
    if (on('trade')) {
      const byAgent = new Map<string, [number, number][]>();
      for (const e of s.events) if ((e.type === 'trade' || e.type === 'gift' || e.type === 'payment') && e.x !== undefined) for (const a of e.actors) { const l = byAgent.get(a) ?? []; l.push([e.x, e.y!]); byAgent.set(a, l); }
      for (const pts of byAgent.values()) {
        if (pts.length < 2) continue;
        g.lineStyle(2, 0xffd54f, 0.55);
        for (let i = 1; i < pts.length; i++) g.lineBetween(pts[i - 1][0] * TILE, pts[i - 1][1] * TILE, pts[i][0] * TILE, pts[i][1] * TILE);
      }
      for (const e of recent) if ((e.type === 'trade' || e.type === 'gift') && e.x !== undefined) g.fillStyle(0xffd54f, 0.9).fillCircle(e.x * TILE, e.y! * TILE, 3);
    }
    if (on('danger')) {
      for (const an of s.frame?.animals ?? []) if (an.k === 'wolf') g.lineStyle(1.5, 0xff5252, 0.8).strokeCircle(an.x * TILE, an.y * TILE, 7 * TILE);
    }
    // the safe zone is always shown once it is closing (and its target once announced)
    const z = s.stats?.zone;
    if (z && z.active !== false) {
      g.lineStyle(4, 0x40c4ff, 0.95).strokeCircle(z.x * TILE, z.y * TILE, z.r * TILE);
      g.lineStyle(10, 0x40c4ff, 0.18).strokeCircle(z.x * TILE, z.y * TILE, z.r * TILE + 6);
    } else if (z && z.startsIn !== undefined && z.startsIn <= 1440) {
      g.lineStyle(2, 0x40c4ff, 0.6).strokeCircle(z.x * TILE, z.y * TILE, (z.finalR ?? 10) * TILE);
      text(z.x * TILE, z.y * TILE - (z.finalR ?? 10) * TILE - 10, 'Final safe zone', '#9be3ff', 12);
    }
    if (on('perception') && s.selected) {
      const a = this.agentSprites.get(s.selected);
      const p = this.perception?.agentId === s.selected ? this.perception.explored : null;
      if (p) {
        const cw = Math.ceil(s.world.width / 8);
        for (let i = 0; i < p.length; i++) if (!p[i]) g.fillStyle(0x000000, 0.55).fillRect((i % cw) * 8 * TILE, Math.floor(i / cw) * 8 * TILE, 8 * TILE, 8 * TILE);
      }
      if (a) g.lineStyle(2, 0xffe08a, 0.9).strokeCircle(a.x, a.y, 10 * TILE * (1 - (s.stats?.darkness ?? 0) * 0.5));
    }
    if (on('settlements')) {
      for (const st of s.settlements) {
        const grp = st.groupId ? s.groupMap.get(st.groupId) : undefined;
        text(st.x * TILE + 8, st.y * TILE - 28, `⌂ ${st.name}`, grp?.color ?? '#ffe9b0', 13);
      }
      for (const lm of s.world.landmarks) if (['town', 'lake', 'mountains', 'forest'].includes(lm.kind)) text(lm.x * TILE, lm.y * TILE, lm.name, '#d7e3f4', 11);
      for (const lm of s.world.landmarks) if (lm.kind === 'monument') text(lm.x * TILE, lm.y * TILE + 10, `⚑ ${lm.name}`, '#f2c46a', 12);
    }
    void STRUCTURES;
  }
}

interface Sample { t: number; x: number; y: number }

/** Records a server position; a jump of more than 4 tiles starts a fresh track (no sliding across the map). */
function pushSample(h: Sample[], t: number, x: number, y: number) {
  const last = h[h.length - 1];
  if (last && t <= last.t) { last.x = x; last.y = y; return; }
  if (last && Math.hypot(x - last.x, y - last.y) > 16 * 4) h.length = 0;
  h.push({ t, x, y });
  if (h.length > 10) h.shift();
}

/** Position at world tick t, interpolated between the samples around it (held at the ends). */
function sampleAt(h: Sample[], t: number): { x: number; y: number } {
  if (!h.length) return { x: 0, y: 0 };
  if (t <= h[0].t) return h[0];
  for (let i = h.length - 1; i > 0; i--) {
    const a = h[i - 1], b = h[i];
    if (t >= a.t) {
      if (t >= b.t) return b;
      const p = (t - a.t) / (b.t - a.t);
      return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
    }
  }
  return h[h.length - 1];
}

/**
 * Synthesised sound design (WebAudio, no audio files): a soft wind/birdsong bed by day,
 * crickets at night, rain noise, and short cues for significant events. Off by default.
 */
import { store } from './store';
import type { WorldEventView } from '../shared/protocol';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let windGain: GainNode | null = null;
let rainGain: GainNode | null = null;
let timer: number | null = null;
let lastEventId = 0;
export let soundOn = false;

function noiseBuffer(c: AudioContext, seconds = 2): AudioBuffer {
  const b = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
  return b;
}

function loopNoise(c: AudioContext, filterFreq: number, gain: GainNode) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 3); src.loop = true;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq;
  src.connect(f).connect(gain); src.start();
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, glide?: number) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
}

const CUES: Record<string, () => void> = {
  death: () => { tone(196, 1.6, 'sine', 0.18); tone(147, 2.2, 'sine', 0.12, 0.25); },
  group_founded: () => { tone(523, 0.25, 'triangle', 0.12); tone(659, 0.25, 'triangle', 0.12, 0.12); tone(784, 0.4, 'triangle', 0.12, 0.24); },
  settlement_founded: () => { tone(392, 0.3, 'triangle', 0.1); tone(587, 0.5, 'triangle', 0.1, 0.15); },
  attack: () => { tone(110, 0.15, 'sawtooth', 0.06, 0, 70); },
  betrayal: () => { tone(311, 0.5, 'square', 0.05); tone(294, 0.7, 'square', 0.05, 0.2); },
  leadership: () => { tone(440, 0.3, 'triangle', 0.1); tone(554, 0.3, 'triangle', 0.1, 0.1); tone(659, 0.6, 'triangle', 0.1, 0.2); },
  construction_complete: () => { tone(880, 0.08, 'square', 0.03); tone(988, 0.12, 'square', 0.03, 0.08); },
  intervention: () => { tone(220, 0.6, 'sawtooth', 0.05, 0, 330); },
  explosion: () => { tone(70, 0.9, 'sawtooth', 0.16, 0, 30); tone(45, 1.3, 'sine', 0.2, 0.05, 25); },
  fire_bomb: () => { tone(160, 0.6, 'sawtooth', 0.06, 0, 90); },
  turret: () => { for (let i = 0; i < 4; i++) tone(900, 0.03, 'square', 0.04, i * 0.09, 500); },
  trap: () => { tone(330, 0.12, 'square', 0.06, 0, 120); },
};

export function setSound(on: boolean) {
  soundOn = on;
  if (on && !ctx) {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination);
    windGain = ctx.createGain(); windGain.gain.value = 0.05; windGain.connect(master);
    rainGain = ctx.createGain(); rainGain.gain.value = 0; rainGain.connect(master);
    loopNoise(ctx, 380, windGain);
    loopNoise(ctx, 2600, rainGain);
    lastEventId = store.get().events.at(-1)?.id ?? 0;
  }
  if (ctx) { if (on) void ctx.resume(); else void ctx.suspend(); }
  if (on && timer === null) timer = window.setInterval(ambience, 400);
  if (!on && timer !== null) { clearInterval(timer); timer = null; }
}

function ambience() {
  if (!ctx || !soundOn) return;
  const s = store.get();
  const dark = s.stats?.darkness ?? 0;
  const weather = s.stats?.weather ?? 'clear';
  const running = !!s.stats?.running;
  windGain!.gain.setTargetAtTime(running ? (weather === 'storm' ? 0.12 : 0.045) : 0.015, ctx.currentTime, 1);
  rainGain!.gain.setTargetAtTime(running && (weather === 'rain' || weather === 'storm') ? (weather === 'storm' ? 0.09 : 0.05) : 0, ctx.currentTime, 1.5);
  if (running) {
    if (dark > 0.6 && Math.random() < 0.35) { const f = 4200 + Math.random() * 600; for (let i = 0; i < 3; i++) tone(f, 0.04, 'sine', 0.012, i * 0.07); }
    else if (dark < 0.3 && weather === 'clear' && Math.random() < 0.12) { const f = 1800 + Math.random() * 1400; tone(f, 0.12, 'sine', 0.02, 0, f * 1.3); tone(f * 1.2, 0.1, 'sine', 0.015, 0.14, f); }
  }
  const evs: WorldEventView[] = s.events.filter((e) => e.id > lastEventId);
  if (evs.length) lastEventId = evs[evs.length - 1].id;
  const cue = evs.filter((e) => CUES[e.type]).sort((a, b) => b.importance - a.importance)[0];
  if (cue && (cue.importance >= 5 || cue.type === 'construction_complete')) CUES[cue.type]();
}

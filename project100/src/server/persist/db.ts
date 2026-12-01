import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { WorldEvent } from '../sim/types';
import { APP_HOME } from '../paths';
import type { MemoryItem } from '../memory/memory';
import type { DecisionRecord } from '../ai/cognition';

export const DATA_DIR = path.resolve(process.env.P100_DATA_DIR ?? path.join(APP_HOME, 'data'));
export const EXPERIMENTS_DIR = path.join(DATA_DIR, 'experiments');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS snapshots(id INTEGER PRIMARY KEY AUTOINCREMENT, tick INTEGER, label TEXT, kind TEXT, created_at TEXT, state BLOB);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, tick INTEGER, day INTEGER, type TEXT, importance INTEGER, actors TEXT, x REAL, y REAL, text TEXT, data TEXT);
CREATE INDEX IF NOT EXISTS events_tick ON events(tick);
CREATE INDEX IF NOT EXISTS events_type ON events(type);
CREATE TABLE IF NOT EXISTS event_actors(event_id INTEGER, agent_id TEXT);
CREATE INDEX IF NOT EXISTS event_actors_agent ON event_actors(agent_id);
CREATE TABLE IF NOT EXISTS memories(id INTEGER PRIMARY KEY, agent_id TEXT, tick INTEGER, kind TEXT, text TEXT, importance INTEGER, source TEXT, about TEXT, consolidated INTEGER);
CREATE INDEX IF NOT EXISTS memories_agent ON memories(agent_id);
CREATE TABLE IF NOT EXISTS decisions(id INTEGER PRIMARY KEY AUTOINCREMENT, agent_id TEXT, tick INTEGER, kind TEXT, controller TEXT, provider TEXT, model TEXT, served_model TEXT, status TEXT, latency_ms INTEGER, input_tokens INTEGER, output_tokens INTEGER, cache_read INTEGER, cache_write INTEGER, cost_usd REAL, triggers TEXT, prompt BLOB, response TEXT, parsed TEXT, error TEXT);
CREATE INDEX IF NOT EXISTS decisions_agent ON decisions(agent_id);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id TEXT, tick INTEGER, speaker_id TEXT, addressee TEXT, text TEXT, hearers TEXT);
CREATE INDEX IF NOT EXISTS messages_speaker ON messages(speaker_id);
CREATE INDEX IF NOT EXISTS messages_conv ON messages(conversation_id);
CREATE TABLE IF NOT EXISTS frames(tick INTEGER PRIMARY KEY, data BLOB);
CREATE TABLE IF NOT EXISTS metrics(tick INTEGER PRIMARY KEY, data TEXT);
`;

export class ExperimentDB {
  db: DatabaseSync;
  private q = { events: [] as WorldEvent[], memories: [] as MemoryItem[], memUpdates: [] as MemoryItem[], decisions: [] as DecisionRecord[], messages: [] as any[], frames: [] as { tick: number; data: unknown }[], metrics: [] as { tick: number; data: unknown }[] };

  constructor(public dir: string) {
    fs.mkdirSync(dir, { recursive: true });
    this.db = new DatabaseSync(path.join(dir, 'sim.db'));
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;');
    this.db.exec(SCHEMA);
  }

  setMeta(key: string, value: unknown) { this.db.prepare('INSERT OR REPLACE INTO meta(key,value) VALUES(?,?)').run(key, JSON.stringify(value)); }
  getMeta<T>(key: string): T | undefined {
    const r = this.db.prepare('SELECT value FROM meta WHERE key=?').get(key) as { value: string } | undefined;
    return r ? JSON.parse(r.value) : undefined;
  }

  queueEvent(e: WorldEvent) { this.q.events.push(e); }
  queueMemory(m: MemoryItem) { this.q.memories.push(m); }
  queueMemoryUpdate(m: MemoryItem) { this.q.memUpdates.push(m); }
  queueDecision(d: DecisionRecord) { this.q.decisions.push(d); }
  queueMessage(m: any) { this.q.messages.push(m); }
  queueFrame(tick: number, data: unknown) { this.q.frames.push({ tick, data }); }
  queueMetric(tick: number, data: unknown) { this.q.metrics.push({ tick, data }); }

  flush() {
    const q = this.q;
    if (!q.events.length && !q.memories.length && !q.decisions.length && !q.messages.length && !q.frames.length && !q.metrics.length && !q.memUpdates.length) return;
    this.db.exec('BEGIN');
    try {
      const ev = this.db.prepare('INSERT OR REPLACE INTO events(id,tick,day,type,importance,actors,x,y,text,data) VALUES(?,?,?,?,?,?,?,?,?,?)');
      const ea = this.db.prepare('INSERT INTO event_actors(event_id,agent_id) VALUES(?,?)');
      for (const e of q.events) {
        ev.run(e.id, e.tick, Math.floor((e.tick + 360) / 1440) + 1, e.type, e.importance, JSON.stringify(e.actors), e.x ?? null, e.y ?? null, e.text, e.data ? JSON.stringify(e.data) : null);
        for (const a of e.actors) ea.run(e.id, a);
      }
      const mem = this.db.prepare('INSERT OR REPLACE INTO memories(id,agent_id,tick,kind,text,importance,source,about,consolidated) VALUES(?,?,?,?,?,?,?,?,?)');
      for (const m of [...q.memories, ...q.memUpdates]) mem.run(m.id, m.agentId, m.tick, m.kind, m.text, m.importance, m.source, JSON.stringify(m.about), m.consolidated ? 1 : 0);
      const dec = this.db.prepare('INSERT INTO decisions(agent_id,tick,kind,controller,provider,model,served_model,status,latency_ms,input_tokens,output_tokens,cache_read,cache_write,cost_usd,triggers,prompt,response,parsed,error) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
      for (const d of q.decisions) {
        dec.run(d.agentId, d.tick, d.kind, d.controller, d.provider, d.model, d.servedModel, d.status, d.latencyMs, d.usage.input, d.usage.output, d.usage.cacheRead, d.usage.cacheWrite, d.costUsd, JSON.stringify(d.triggers), d.prompt ? zlib.deflateSync(d.prompt) : null, d.response, d.parsed ? JSON.stringify(d.parsed) : null, d.error);
      }
      const msg = this.db.prepare('INSERT INTO messages(conversation_id,tick,speaker_id,addressee,text,hearers) VALUES(?,?,?,?,?,?)');
      for (const m of q.messages) msg.run(m.conversationId, m.tick, m.speakerId, m.addressee, m.text, JSON.stringify(m.hearers));
      const fr = this.db.prepare('INSERT OR REPLACE INTO frames(tick,data) VALUES(?,?)');
      for (const f of q.frames) fr.run(f.tick, zlib.deflateSync(JSON.stringify(f.data)));
      const me = this.db.prepare('INSERT OR REPLACE INTO metrics(tick,data) VALUES(?,?)');
      for (const m of q.metrics) me.run(m.tick, JSON.stringify(m.data));
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    this.q = { events: [], memories: [], memUpdates: [], decisions: [], messages: [], frames: [], metrics: [] };
  }

  saveSnapshot(tick: number, label: string, kind: string, state: unknown): number {
    this.flush();
    const blob = zlib.gzipSync(JSON.stringify(state));
    const r = this.db.prepare('INSERT INTO snapshots(tick,label,kind,created_at,state) VALUES(?,?,?,?,?)').run(tick, label, kind, new Date().toISOString(), blob);
    // keep the last 12 automatic snapshots
    this.db.prepare(`DELETE FROM snapshots WHERE kind='auto' AND id NOT IN (SELECT id FROM snapshots WHERE kind='auto' ORDER BY id DESC LIMIT 12)`).run();
    return Number(r.lastInsertRowid);
  }

  listSnapshots() { return this.db.prepare('SELECT id,tick,label,kind,created_at FROM snapshots ORDER BY id DESC').all() as any[]; }

  loadSnapshot(id?: number): { id: number; tick: number; state: any } | null {
    const r = (id ? this.db.prepare('SELECT id,tick,state FROM snapshots WHERE id=?').get(id) : this.db.prepare('SELECT id,tick,state FROM snapshots ORDER BY id DESC LIMIT 1').get()) as any;
    if (!r) return null;
    return { id: r.id, tick: r.tick, state: JSON.parse(zlib.gunzipSync(r.state).toString('utf8')) };
  }

  loadMemories(maxTick: number): MemoryItem[] {
    const rows = this.db.prepare('SELECT * FROM memories WHERE tick <= ? ORDER BY id').all(maxTick) as any[];
    return rows.map((r) => ({ id: r.id, agentId: r.agent_id, tick: r.tick, kind: r.kind, text: r.text, importance: r.importance, source: r.source, about: JSON.parse(r.about), consolidated: !!r.consolidated }));
  }

  /** Removes everything recorded after `tick` (used when a branch is created from an older snapshot). */
  truncateAfter(tick: number) {
    this.flush();
    for (const t of ['events', 'memories', 'decisions', 'messages', 'frames', 'metrics']) this.db.prepare(`DELETE FROM ${t} WHERE tick > ?`).run(tick);
    this.db.prepare('DELETE FROM event_actors WHERE event_id NOT IN (SELECT id FROM events)').run();
    this.db.prepare('DELETE FROM snapshots WHERE tick > ?').run(tick);
  }

  queryEvents(opts: { q?: string; type?: string; agent?: string; minImportance?: number; fromTick?: number; toTick?: number; limit?: number; offset?: number; group?: string }) {
    const where: string[] = [];
    const args: any[] = [];
    if (opts.q) { where.push('e.text LIKE ?'); args.push(`%${opts.q}%`); }
    if (opts.type) { const types = opts.type.split(','); where.push(`e.type IN (${types.map(() => '?').join(',')})`); args.push(...types); }
    if (opts.minImportance) { where.push('e.importance >= ?'); args.push(opts.minImportance); }
    if (opts.fromTick != null) { where.push('e.tick >= ?'); args.push(opts.fromTick); }
    if (opts.toTick != null) { where.push('e.tick <= ?'); args.push(opts.toTick); }
    if (opts.agent) { where.push('e.id IN (SELECT event_id FROM event_actors WHERE agent_id = ?)'); args.push(opts.agent); }
    if (opts.group) { where.push('e.data LIKE ?'); args.push(`%${opts.group}%`); }
    const sql = `SELECT * FROM events e ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY e.id DESC LIMIT ? OFFSET ?`;
    args.push(opts.limit ?? 200, opts.offset ?? 0);
    return (this.db.prepare(sql).all(...args) as any[]).map((r) => ({ id: r.id, tick: r.tick, day: r.day, type: r.type, importance: r.importance, actors: JSON.parse(r.actors), x: r.x, y: r.y, text: r.text, data: r.data ? JSON.parse(r.data) : undefined }));
  }

  decisionsFor(agentId: string, limit = 30, withPrompt = false) {
    const rows = this.db.prepare('SELECT * FROM decisions WHERE agent_id=? ORDER BY id DESC LIMIT ?').all(agentId, limit) as any[];
    return rows.map((r) => ({ id: r.id, tick: r.tick, kind: r.kind, controller: r.controller, provider: r.provider, model: r.model, servedModel: r.served_model, status: r.status, latencyMs: r.latency_ms, inputTokens: r.input_tokens, outputTokens: r.output_tokens, costUsd: r.cost_usd, triggers: JSON.parse(r.triggers ?? '[]'), response: r.response, parsed: r.parsed ? JSON.parse(r.parsed) : null, error: r.error, prompt: withPrompt && r.prompt ? zlib.inflateSync(r.prompt).toString('utf8') : undefined }));
  }

  messagesFor(agentId: string, limit = 80) {
    return (this.db.prepare(`SELECT * FROM messages WHERE conversation_id IN (SELECT DISTINCT conversation_id FROM messages WHERE speaker_id = ? OR hearers LIKE ?) ORDER BY id DESC LIMIT ?`).all(agentId, `%"${agentId}"%`, limit) as any[])
      .map((r) => ({ conversationId: r.conversation_id, tick: r.tick, speakerId: r.speaker_id, addressee: r.addressee, text: r.text, hearers: JSON.parse(r.hearers) }));
  }

  /** The most recent things said aloud anywhere, oldest first. */
  recentMessages(limit = 120) {
    return (this.db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT ?').all(limit) as any[]).reverse()
      .map((r) => ({ conv: r.conversation_id as string, tick: r.tick as number, agentId: r.speaker_id as string, to: (r.addressee as string | null) ?? null, text: r.text as string, heard: (JSON.parse(r.hearers) as string[]).length }));
  }

  memoriesFor(agentId: string, limit = 400) {
    return (this.db.prepare('SELECT * FROM memories WHERE agent_id=? ORDER BY id DESC LIMIT ?').all(agentId, limit) as any[])
      .map((r) => ({ id: r.id, tick: r.tick, kind: r.kind, text: r.text, importance: r.importance, source: r.source, consolidated: !!r.consolidated }));
  }

  metrics() { return (this.db.prepare('SELECT tick,data FROM metrics ORDER BY tick').all() as any[]).map((r) => ({ tick: r.tick, ...JSON.parse(r.data) })); }

  frames(from: number, to: number) {
    return (this.db.prepare('SELECT tick,data FROM frames WHERE tick BETWEEN ? AND ? ORDER BY tick').all(from, to) as any[]).map((r) => ({ tick: r.tick, ...JSON.parse(zlib.inflateSync(r.data).toString('utf8')) }));
  }
  frameRange() { return this.db.prepare('SELECT MIN(tick) AS min, MAX(tick) AS max, COUNT(*) AS n FROM frames').get() as { min: number; max: number; n: number }; }

  decisionTable() {
    return this.db.prepare('SELECT agent_id,tick,kind,controller,provider,model,served_model,status,latency_ms,input_tokens,output_tokens,cache_read,cache_write,cost_usd,triggers,parsed,error FROM decisions ORDER BY id').all() as any[];
  }
  allEvents() { return this.db.prepare('SELECT * FROM events ORDER BY id').all() as any[]; }

  close() { try { this.flush(); this.db.close(); } catch { /* ignore */ } }
}

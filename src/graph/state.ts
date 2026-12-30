// What each cell has seen: staleness by versions, not timestamps.
//
// When a cell runs, it records the version of every input it saw (one per edge into it). A cell needs to
// run if it never ran, was edited since, or an input it saw has a newer version, or an input itself
// needs to run. With run reports (PROTOCOL.md, "report") only the names that changed get a new version,
// so a dependent whose inputs came out the same does not need to run: the same rule, nothing extra.
import type { Edge, Graph } from './graph.js';

export class Tracker {
  /** cells edited since they last ran (or never ran) */
  private dirty = new Set<string>();
  private everRan = new Set<string>();
  /** per cell: how often it ran with unknown changes (all its names count as changed) */
  private gen = new Map<string, number>();
  /** per cell: how often it ran at all (handle and global edges: any run counts) */
  private runs = new Map<string, number>();
  /** per cell and name: how often a run reported that name as changed */
  private names = new Map<string, number>();
  /** per cell: the token of each edge into it, as of its last run */
  private seen = new Map<string, Map<string, string>>();

  /** the cell's source changed */
  edited(id: string): void {
    this.dirty.add(id);
  }

  /** the cell ran; changed: the names whose values changed, if the kernel reports them */
  ran(g: Graph, id: string, changed?: string[]): void {
    this.dirty.delete(id);
    this.everRan.add(id);
    this.runs.set(id, (this.runs.get(id) ?? 0) + 1);
    if (changed === undefined) this.gen.set(id, (this.gen.get(id) ?? 0) + 1);
    else for (const n of changed) this.names.set(key(id, n), (this.names.get(key(id, n)) ?? 0) + 1);
    const tokens = new Map<string, string>();
    for (const e of g.up.get(id) ?? []) tokens.set(edgeKey(e), this.token(e));
    this.seen.set(id, tokens);
  }

  /** the kernel lost its state (a restart): everything must run again */
  forget(): void {
    this.everRan.clear();
    this.seen.clear();
  }

  /** a cell was deleted */
  remove(id: string): void {
    this.dirty.delete(id);
    this.everRan.delete(id);
    this.seen.delete(id);
  }

  /** Has the cell run since the kernel started? (Only such cells run again as dependents.) */
  hasRun(id: string): boolean {
    return this.everRan.has(id);
  }

  /** Does the cell's output not match its code and its inputs? (memo: one answer per graph state) */
  needsRun(g: Graph, id: string, memo = new Map<string, boolean>()): boolean {
    const known = memo.get(id);
    if (known !== undefined) return known;
    memo.set(id, true); // a cycle: treat as needing to run (blocked cells cannot run anyway)
    let r = !this.everRan.has(id) || this.dirty.has(id) || g.blocked.has(id);
    if (!r) {
      const seen = this.seen.get(id);
      for (const e of g.up.get(id) ?? [])
        if (seen?.get(edgeKey(e)) !== this.token(e) || this.needsRun(g, e.from, memo)) {
          r = true;
          break;
        }
    }
    memo.set(id, r);
    return r;
  }

  /** Has the edge's source changed what the target saw at its last run? */
  changedFor(g: Graph, e: Edge): boolean {
    return this.seen.get(e.to)?.get(edgeKey(e)) !== this.token(e);
  }

  /** Every cell that needs to run: the stale marks of the view. */
  stale(g: Graph): Set<string> {
    const memo = new Map<string, boolean>();
    return new Set(g.order.filter(id => this.needsRun(g, id, memo)));
  }

  clone(): Tracker {
    const t = new Tracker();
    t.dirty = new Set(this.dirty);
    t.everRan = new Set(this.everRan);
    t.gen = new Map(this.gen);
    t.runs = new Map(this.runs);
    t.names = new Map(this.names);
    t.seen = new Map([...this.seen].map(([k, v]) => [k, new Map(v)]));
    return t;
  }

  /** what an edge carries now: the versions of its names (name edges) or the source's runs (others) */
  private token(e: Edge): string {
    const g = this.gen.get(e.from) ?? 0;
    if (e.kind !== 'name') return `${g}/${this.runs.get(e.from) ?? 0}`;
    return `${g}/${e.why.map(n => this.names.get(key(e.from, n)) ?? 0).join(',')}`;
  }
}

const key = (id: string, name: string) => `${id}\u0000${name}`;
const edgeKey = (e: Edge) => `${e.from}\u0000${e.kind}`;

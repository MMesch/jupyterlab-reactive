// What running a cell does: its prerequisites first, then the cell, then what depends on it, one cell at
// a time in the graph's order. The front end asks a Run for the next cell, runs it through the notebook,
// tells the tracker (with the kernel's report, if any) and the Run, and asks again.
import { upstream, type Graph, type Problem } from './graph.js';
import type { Tracker } from './state.js';

export interface Settings {
  /** off: run just the cell; mark: dependents are only marked stale; run: pure dependents run again */
  mode: 'off' | 'mark' | 'run';
  /** auto: stale cells the cell needs run first; offer: they are listed, not run; off: neither */
  prerequisites: 'auto' | 'offer' | 'off';
}

export const DEFAULTS: Settings = { mode: 'run', prerequisites: 'auto' };

export interface Refusal {
  refused: Problem[];
}

/** The stale cells a cell needs, in the order they would run. */
export function prerequisites(g: Graph, t: Tracker, id: string): string[] {
  const memo = new Map<string, boolean>();
  return [...upstream(g.up, id)]
    .filter(u => !g.blocked.has(u) && t.needsRun(g, u, memo))
    .sort((a, b) => rankOf(g, a) - rankOf(g, b));
}

/** Why the cell may not run (it is in a cycle, defines a name another cell defines, or the kernel said
 *  so), or nothing. A cell that needs a blocked one may run: that one is left out of its prerequisites. */
export function refusal(g: Graph, id: string): Problem[] {
  return g.problems.filter(p => p.cell === id && (p.kind === 'cycle' || p.kind === 'conflict' || p.kind === 'kernel'));
}

/** Running one cell (and what comes with it), step by step. */
export class Run {
  /** cells that will run, not yet run */
  private pending = new Set<string>();
  readonly done: string[] = [];
  /** with prerequisites offer: the stale cells the cell needs, listed for the user */
  readonly offered: string[];

  constructor(
    private g: Graph,
    private t: Tracker,
    readonly cell: string,
    private settings: Settings = DEFAULTS
  ) {
    const pre = settings.mode === 'off' || settings.prerequisites === 'off' ? [] : prerequisites(g, t, cell);
    this.offered = settings.prerequisites === 'offer' ? pre : [];
    if (settings.prerequisites === 'auto') for (const p of pre) this.pending.add(p);
    this.pending.add(cell);
  }

  /** The next cell to run, or undefined when the run is over. */
  next(): string | undefined {
    let best: string | undefined;
    for (const id of this.pending) if (best === undefined || rankOf(this.g, id) < rankOf(this.g, best)) best = id;
    return best;
  }

  /** The cell ran (the tracker was told already): what depends on it and changed may run next. */
  ran(id: string): void {
    this.pending.delete(id);
    this.done.push(id);
    if (this.settings.mode !== 'run') return;
    for (const e of this.g.down.get(id) ?? []) {
      const to = e.to;
      if (this.done.includes(to) || this.pending.has(to) || this.g.blocked.has(to)) continue;
      if (this.g.nodes.get(to)?.effectful) continue; // effectful cells wait for the user (stale)
      if (!this.t.hasRun(to)) continue; // a cell that never ran waits for the user too
      if (this.t.changedFor(this.g, e)) this.pending.add(to);
    }
  }

  /** The cell was sent to the kernel; ran or failed follows when it finishes. */
  sent(id: string): void {
    this.pending.delete(id);
  }

  /** The cell will not run as part of this run (the user queued it already, or it is gone). */
  skip(id: string): void {
    this.pending.delete(id);
  }

  /** The cell failed: nothing that depends on it runs. */
  failed(id: string): void {
    this.pending.delete(id);
    this.done.push(id);
    const below = new Set<string>();
    const stack = [id];
    while (stack.length)
      for (const e of this.g.down.get(stack.pop()!) ?? [])
        if (!below.has(e.to)) {
          below.add(e.to);
          stack.push(e.to);
        }
    for (const b of below) this.pending.delete(b);
  }
}

/** Plan a run, or say why the cell may not run. */
export function plan(g: Graph, t: Tracker, id: string, settings: Settings = DEFAULTS): Run | Refusal {
  const refused = refusal(g, id);
  if (refused.length) return { refused };
  return new Run(g, t, id, settings);
}

/** The cells a run would run, in order, if every cell that runs changes everything it defines. */
export function simulate(g: Graph, t: Tracker, id: string, settings: Settings = DEFAULTS): string[] {
  const t2 = t.clone();
  const p = plan(g, t2, id, settings);
  if ('refused' in p) return [];
  for (let c = p.next(); c !== undefined; c = p.next()) {
    t2.ran(g, c);
    p.ran(c);
  }
  return p.done;
}

/** For every cell: how many other cells running it would run (the +N on its Run button). */
export function previews(g: Graph, t: Tracker, settings: Settings = DEFAULTS): Map<string, number> {
  return new Map(g.order.map(id => [id, Math.max(0, simulate(g, t, id, settings).length - 1)]));
}

const rankOf = (g: Graph, id: string) => g.rank.get(id) ?? Number.MAX_SAFE_INTEGER;

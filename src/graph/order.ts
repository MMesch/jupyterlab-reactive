// The naming rule `last` (Python): whatever ran last wins, wherever it is on the page. Plans follow page
// order; this finds where what a cell actually saw differs from the definition above it.
import type { CellFacts } from './graph.js';

export interface OutOfOrder {
  /** the cell that used the name */
  cell: string;
  name: string;
  /** the cell whose definition it saw when it last ran */
  saw: string;
  /** the nearest definition above it on the page, if any */
  expected: string | undefined;
}

/** history: the cells in the order they ran (a cell may appear many times). */
export function outOfOrder(cells: CellFacts[], history: string[]): OutOfOrder[] {
  const byId = new Map(cells.map(c => [c.id, c]));
  const lastDefiner = new Map<string, string>();
  const saw = new Map<string, Map<string, string>>();
  for (const id of history) {
    const c = byId.get(id);
    if (!c || c.error) continue;
    const seen = new Map<string, string>();
    for (const n of c.uses) {
      const d = lastDefiner.get(n);
      if (d !== undefined && d !== id) seen.set(n, d);
    }
    saw.set(id, seen);
    for (const n of c.defines) lastDefiner.set(n, id);
  }
  const out: OutOfOrder[] = [];
  const above = new Map<string, string>();
  for (const c of cells) {
    if (c.error) continue;
    const seen = saw.get(c.id);
    if (seen)
      for (const n of c.uses) {
        const s = seen.get(n);
        if (s !== undefined && s !== above.get(n)) out.push({ cell: c.id, name: n, saw: s, expected: above.get(n) });
      }
    for (const n of c.defines) above.set(n, c.id);
  }
  return out;
}

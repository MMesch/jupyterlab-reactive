// Where the cell graph draws each cell (no JupyterLab here, unit-tested in test/layout.test.mjs).
// Three layouts, picked in the graph's bar:
//
// - `pageLayout`: notebook order, one cell per row, under the notebook's headings; edges are arcs on
//   the right, shorter arcs nearer the cells (lanes). As narrow as one cell, reads like the notebook.
// - `depthLayout`: rows by dependency (after jupyterlite-purescript-kernel's dependency view, BSD-3,
//   same author): connected cells form a group, groups stack in page order; a cell goes one row below
//   the lowest cell above it on the page that it depends on. Within a row, cells sit under what they
//   use (fewer crossings); a row wider than `maxColumns` wraps.
// - `aroundLayout`: one cell, what it needs above (by distance) and what needs it below; nothing else.
import type { Edge } from '../graph/index.js';

export interface Place {
  id: string;
  /** the row and the column within it */
  layer: number;
  column: number;
}

export interface Section {
  /** the row the heading is drawn in (a row of its own, no cell in it) */
  layer: number;
  title: string;
}

export interface Layout {
  places: Place[];
  /** headings between rows (notebook order) */
  sections: Section[];
  /** per edge (same index as the edges given): its lane on the right (notebook order), else -1 */
  lanes: number[];
  kind: LayoutKind;
  /** by degree: each cell's count (shown on its node) */
  degree?: Map<string, number>;
}

export type LayoutKind = 'page' | 'depth' | 'around' | 'out' | 'in';

export const LAYOUTS: { kind: LayoutKind; label: string; caption: string }[] = [
  { kind: 'page', label: 'Notebook', caption: 'One cell per row, in notebook order, under its headings' },
  { kind: 'depth', label: 'Depth', caption: 'Rows by dependency: each cell below what it uses' },
  { kind: 'around', label: 'Around cell', caption: 'Only this cell, what it needs and what needs it' },
  { kind: 'out', label: 'Most used', caption: 'One cell per row, the cells most others use first' },
  { kind: 'in', label: 'Most inputs', caption: 'One cell per row, the cells that use the most others first' }
];

const inOrder = (order: string[], edges: Edge[]) => {
  const position = new Map(order.map((id, i) => [id, i]));
  return { position, edges: edges.filter(e => position.has(e.from) && position.has(e.to) && e.from !== e.to) };
};

/**
 * Notebook order. `headings` gives, for a cell, the heading it is under (the nearest markdown heading
 * above it), if any; a heading row goes in where that changes. Lanes: arcs nested by span, packed
 * greedily so arcs that don't overlap share a lane.
 */
export function pageLayout(order: string[], edges: Edge[], headings?: (id: string) => string | undefined): Layout {
  const places: Place[] = [];
  const sections: Section[] = [];
  let layer = 0;
  let current: string | undefined;
  for (const id of order) {
    const h = headings?.(id);
    if (h && h !== current) {
      sections.push({ layer, title: h });
      layer++;
    }
    current = h;
    places.push({ id, layer, column: 0 });
    layer++;
  }
  const row = new Map(places.map(p => [p.id, p.layer]));
  const lanes = edges.map(() => -1);
  const spans = edges
    .map((e, i) => ({ i, a: row.get(e.from), b: row.get(e.to) }))
    .filter((s): s is { i: number; a: number; b: number } => s.a !== undefined && s.b !== undefined && s.a !== s.b)
    .map(s => ({ i: s.i, lo: Math.min(s.a, s.b), hi: Math.max(s.a, s.b) }))
    .sort((x, y) => x.hi - x.lo - (y.hi - y.lo) || x.lo - y.lo);
  const taken: { lo: number; hi: number }[][] = [];
  for (const s of spans) {
    // arcs that touch only at a cell may share a lane
    let lane = 0;
    while (taken[lane]?.some(t => s.lo < t.hi && t.lo < s.hi)) lane++;
    (taken[lane] ??= []).push(s);
    lanes[s.i] = lane;
  }
  return { places, sections, lanes, kind: 'page' };
}

/**
 * One cell per row, ordered by degree: `out`, by how many other cells use it (its dependents);
 * `in`, by how many cells it uses. Distinct cells are counted, not names; ties keep page order.
 * Edges are arcs in lanes, as in notebook order; a heading row on top says what the order is.
 */
export function degreeLayout(order: string[], edges: Edge[], by: 'out' | 'in'): Layout {
  const { position, edges: es } = inOrder(order, edges);
  const count = new Map<string, Set<string>>(order.map(id => [id, new Set()]));
  for (const e of es) (by === 'out' ? count.get(e.from) : count.get(e.to))!.add(by === 'out' ? e.to : e.from);
  const n = (id: string) => count.get(id)!.size;
  const sorted = [...order].sort((a, b) => n(b) - n(a) || position.get(a)! - position.get(b)!);
  const title = by === 'out' ? 'Most used first' : 'Most inputs first';
  const l = pageLayout(sorted, edges, () => title);
  return { ...l, kind: by, degree: new Map(order.map(id => [id, n(id)])) };
}

/** Rows by dependency; within a row, under what each cell uses; rows wrap at `maxColumns`. */
export function depthLayout(order: string[], edges: Edge[], maxColumns = Infinity): Layout {
  const { position, edges: es } = inOrder(order, edges);
  const group = new Map<string, number>();
  let groups = 0;
  const neighbours = new Map<string, string[]>();
  for (const e of es) {
    neighbours.set(e.from, [...(neighbours.get(e.from) ?? []), e.to]);
    neighbours.set(e.to, [...(neighbours.get(e.to) ?? []), e.from]);
  }
  for (const id of order) {
    if (group.has(id)) continue;
    const queue = [id];
    group.set(id, groups);
    while (queue.length)
      for (const other of neighbours.get(queue.shift()!) ?? [])
        if (!group.has(other)) {
          group.set(other, groups);
          queue.push(other);
        }
    groups++;
  }
  const row = new Map<string, number>();
  order.forEach((id, i) => {
    let r = 0;
    for (const e of es)
      if (e.to === id && (position.get(e.from) ?? Infinity) < i) r = Math.max(r, (row.get(e.from) ?? 0) + 1);
    row.set(id, r);
  });
  const offset: number[] = [];
  let next = 0;
  for (let g = 0; g < groups; g++) {
    offset[g] = next;
    next += Math.max(0, ...order.filter(id => group.get(id) === g).map(id => row.get(id)!)) + 1;
  }
  const layers = new Map<number, string[]>();
  for (const id of order) {
    const l = offset[group.get(id)!] + row.get(id)!;
    layers.set(l, [...(layers.get(l) ?? []), id]);
  }
  // Within a row, each cell under the cells it uses (the mean of their columns), top-down; cells with
  // nothing above keep page order. Then wrap: a row of more than maxColumns becomes several.
  const column = new Map<string, number>();
  const places: Place[] = [];
  let extra = 0;
  const width = Math.max(1, Math.floor(maxColumns));
  for (const l of [...layers.keys()].sort((a, b) => a - b)) {
    const ids = layers.get(l)!;
    const centre = (id: string) => {
      const ups = es.filter(e => e.to === id && column.has(e.from)).map(e => column.get(e.from)!);
      return ups.length ? ups.reduce((a, b) => a + b, 0) / ups.length : Infinity;
    };
    const sorted = ids
      .map(id => ({ id, c: centre(id), p: position.get(id)! }))
      .sort((a, b) => (a.c === b.c ? a.p - b.p : a.c - b.c))
      .map(x => x.id);
    sorted.forEach((id, i) => {
      const sub = Math.floor(i / width);
      const col = i % width;
      column.set(id, col);
      places.push({ id, layer: l + extra + sub, column: col });
    });
    extra += Math.max(1, Math.ceil(sorted.length / width)) - 1;
  }
  places.sort((a, b) => position.get(a.id)! - position.get(b.id)!);
  return { places, sections: [], lanes: edges.map(() => -1), kind: 'depth' };
}

/**
 * One cell and what it touches: what it needs (transitively) above, by distance, and what needs it
 * below. Rows wrap at `maxColumns`. Without a cell, notebook order.
 */
export function aroundLayout(order: string[], edges: Edge[], focus: string | null, maxColumns = Infinity): Layout {
  const { position, edges: es } = inOrder(order, edges);
  if (!focus || !position.has(focus)) return pageLayout(order, edges);
  // What it needs (above) and what needs it (below), transitively; a cell in both (a cycle) counts
  // as above. Rows: the longest path to or from the cell within those, so each cell sits above
  // everything it feeds (relaxed at most n times, which also ends cycles).
  const reach = (from: (e: Edge) => string, to: (e: Edge) => string) => {
    const seen = new Set<string>();
    const queue = [focus];
    while (queue.length) {
      const id = queue.shift()!;
      for (const e of es)
        if (from(e) === id && to(e) !== focus && !seen.has(to(e))) {
          seen.add(to(e));
          queue.push(to(e));
        }
    }
    return seen;
  };
  const up = reach(
    e => e.to,
    e => e.from
  );
  const down = reach(
    e => e.from,
    e => e.to
  );
  for (const id of up) down.delete(id);
  const dist = new Map<string, number>([[focus, 0]]);
  for (const id of up) dist.set(id, -1);
  for (const id of down) dist.set(id, 1);
  for (let round = 0; round < order.length; round++) {
    let moved = false;
    for (const e of es) {
      if (up.has(e.from) && (up.has(e.to) || e.to === focus) && dist.get(e.from)! > dist.get(e.to)! - 1) {
        dist.set(e.from, dist.get(e.to)! - 1);
        moved = true;
      }
      if (down.has(e.to) && (down.has(e.from) || e.from === focus) && dist.get(e.to)! < dist.get(e.from)! + 1) {
        dist.set(e.to, dist.get(e.from)! + 1);
        moved = true;
      }
    }
    if (!moved) break;
  }
  const top = Math.min(...dist.values());
  const byLayer = new Map<number, string[]>();
  for (const id of order) {
    const d = dist.get(id);
    if (d === undefined) continue;
    byLayer.set(d - top, [...(byLayer.get(d - top) ?? []), id]);
  }
  const width = Math.max(1, Math.floor(maxColumns));
  const places: Place[] = [];
  let extra = 0;
  for (const l of [...byLayer.keys()].sort((a, b) => a - b)) {
    const ids = byLayer.get(l)!;
    ids.forEach((id, i) => places.push({ id, layer: l + extra + Math.floor(i / width), column: i % width }));
    extra += Math.max(1, Math.ceil(ids.length / width)) - 1;
  }
  return { places, sections: [], lanes: edges.map(() => -1), kind: 'around' };
}

/** The old entry point: rows by dependency, no wrapping. */
export function layout(order: string[], edges: Edge[]): Place[] {
  return depthLayout(order, edges).places;
}

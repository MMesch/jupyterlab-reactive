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
  /** closeness: each cell's centre in pixels (instead of rows and columns) */
  at?: Map<string, { x: number; y: number }>;
}

export type LayoutKind = 'page' | 'depth' | 'around' | 'out' | 'in' | 'close';

export const LAYOUTS: { kind: LayoutKind; label: string; caption: string }[] = [
  { kind: 'page', label: 'Notebook', caption: 'In notebook order, under its headings' },
  { kind: 'depth', label: 'Levels', caption: 'Each cell one row below the cells it uses' },
  { kind: 'around', label: 'Around cell', caption: 'Only this cell, what it needs above, what needs it below' },
  { kind: 'out', label: 'Most used', caption: 'The cells most others use first' },
  { kind: 'in', label: 'Most inputs', caption: 'The cells that use the most others first' },
  { kind: 'close', label: 'Closeness', caption: 'Connected cells drawn close together' }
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

/**
 * Closeness: a force layout (Fruchterman and Reingold) of boxes `w` by `h`: every two cells push each
 * other apart, cells joined by an edge pull together, and all are pulled gently to the middle (so
 * unconnected groups stay near), with cooling. Deterministic: cells start on a
 * spiral in page order. `width` is the room across (the drawing stays about that wide). Afterwards
 * overlapping boxes are pushed apart. Centres in pixels from (0, 0).
 */
export function forceLayout(
  order: string[],
  edges: Edge[],
  w: number,
  h: number,
  width = 360,
  iterations = 300
): Layout {
  const { edges: es } = inOrder(order, edges);
  const n = order.length;
  const index = new Map(order.map((id, i) => [id, i]));
  const k = Math.max(w, h) * 0.9; // about the distance two joined cells settle at
  const xs = new Float64Array(n),
    ys = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    // a spiral, in page order: neighbours on the page start near each other
    const a = i * 2.4;
    const r = k * 0.6 * Math.sqrt(i + 1);
    xs[i] = r * Math.cos(a);
    ys[i] = r * Math.sin(a);
  }
  const pairs = es.map(e => [index.get(e.from)!, index.get(e.to)!] as const);
  let t = k * 2;
  const dx = new Float64Array(n),
    dy = new Float64Array(n);
  for (let it = 0; it < iterations; it++) {
    dx.fill(0);
    dy.fill(0);
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        let ex = xs[i] - xs[j],
          ey = ys[i] - ys[j];
        let d2 = ex * ex + ey * ey;
        if (d2 < 0.01) {
          ex = 0.1 * (i - j);
          ey = 0.1;
          d2 = ex * ex + ey * ey;
        }
        const f = (k * k) / d2; // push: k² / d, along the unit vector
        dx[i] += ex * f;
        dy[i] += ey * f;
        dx[j] -= ex * f;
        dy[j] -= ey * f;
      }
    for (const [a, b] of pairs) {
      const ex = xs[a] - xs[b],
        ey = ys[a] - ys[b];
      const d = Math.sqrt(ex * ex + ey * ey) || 0.01;
      const f = d / k; // pull: d² / k, along the unit vector
      dx[a] -= ex * f;
      dy[a] -= ey * f;
      dx[b] += ex * f;
      dy[b] += ey * f;
    }
    // a pull towards the middle (gravity), or unconnected groups push each other far away
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(xs[i] * xs[i] + ys[i] * ys[i]) || 1;
      dx[i] -= ((xs[i] / r) * (r * r)) / (k * 8);
      dy[i] -= ((ys[i] / r) * (r * r)) / (k * 8);
    }
    for (let i = 0; i < n; i++) {
      const d = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]) || 1;
      const step = Math.min(d, t);
      xs[i] += (dx[i] / d) * step;
      ys[i] += (dy[i] / d) * step;
    }
    t = Math.max(k * 0.02, t * 0.97);
  }
  // About `width` across (a phone): squeeze across, keeping the shape's order; room is made downwards.
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < n; i++) {
    lo = Math.min(lo, xs[i]);
    hi = Math.max(hi, xs[i]);
  }
  const room = Math.max(width - w, 0);
  if (hi - lo > room) for (let i = 0; i < n; i++) xs[i] = lo + ((xs[i] - lo) * room) / (hi - lo || 1);
  // no two boxes overlap (a gap of 8 px): pushed apart up and down, so the width holds
  const byY = order.map((_, i) => i).sort((a, b) => ys[a] - ys[b] || a - b);
  for (let a = 0; a < n; a++)
    for (let b = 0; b < a; b++) {
      const i = byY[a],
        j = byY[b];
      if (Math.abs(xs[i] - xs[j]) < w + 8 && ys[i] - ys[j] < h + 8) ys[i] = ys[j] + h + 8;
    }
  let minX = Infinity,
    minY = Infinity;
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, xs[i]);
    minY = Math.min(minY, ys[i]);
  }
  const at = new Map(order.map((id, i) => [id, { x: xs[i] - minX + w / 2, y: ys[i] - minY + h / 2 }]));
  return {
    places: order.map((id, i) => ({ id, layer: i, column: 0 })),
    sections: [],
    lanes: edges.map(() => -1),
    kind: 'close',
    at
  };
}

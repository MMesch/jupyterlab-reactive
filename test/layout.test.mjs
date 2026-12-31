// The graph's three layouts (src/view/layout.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageLayout, depthLayout, aroundLayout, degreeLayout, forceLayout, layout } from '../lib/view/layout.js';

const e = (from, to, why = ['x']) => ({ from, to, kind: 'name', why });
const at = l => Object.fromEntries(l.places.map(p => [p.id, [p.layer, p.column]]));

// load feeds four cells, each used by one more: wide by depth
const order = ['load', 'a', 'b', 'c', 'd', 'a2', 'b2'];
const edges = [e('load', 'a'), e('load', 'b'), e('load', 'c'), e('load', 'd'), e('a', 'a2'), e('b', 'b2')];

test('notebook order: one column, rows in page order, headings get rows of their own', () => {
  const heads = { load: 'Data', a: 'Data', b: 'Model', c: 'Model', d: 'Model', a2: 'Model', b2: 'Model' };
  const l = pageLayout(order, edges, id => heads[id]);
  assert.deepEqual(
    l.places.map(p => p.column),
    order.map(() => 0)
  );
  assert.deepEqual(l.sections, [
    { layer: 0, title: 'Data' },
    { layer: 3, title: 'Model' }
  ]);
  assert.deepEqual(at(l).load, [1, 0]);
  assert.deepEqual(at(l).b, [4, 0]);
});

test('notebook order: arcs that overlap get different lanes, short arcs nearer the cells', () => {
  const l = pageLayout(order, edges);
  const lane = (from, to) => l.lanes[edges.findIndex(x => x.from === from && x.to === to)];
  assert.equal(lane('load', 'a'), 0, 'the shortest arc is nearest');
  assert.ok(lane('load', 'd') > lane('load', 'c'), 'a longer overlapping arc is further out');
  // a → a2 overlaps load → b, c, d but not load → a: it shares the inner lane with load → a
  assert.notEqual(lane('a', 'a2'), lane('load', 'c'));
  for (let i = 0; i < edges.length; i++)
    for (let j = i + 1; j < edges.length; j++) {
      if (l.lanes[i] !== l.lanes[j]) continue;
      const row = id => order.indexOf(id);
      const [a, b] = [edges[i], edges[j]].map(x => [
        Math.min(row(x.from), row(x.to)),
        Math.max(row(x.from), row(x.to))
      ]);
      assert.ok(!(a[0] < b[1] && b[0] < a[1]), `edges ${i} and ${j} share a lane and overlap`);
    }
});

test('by depth: rows by dependency, as before when nothing wraps', () => {
  const l = depthLayout(order, edges);
  assert.deepEqual(at(l).load, [0, 0]);
  assert.deepEqual(
    ['a', 'b', 'c', 'd'].map(id => at(l)[id][0]),
    [1, 1, 1, 1]
  );
  assert.deepEqual(layout(order, edges), l.places, 'the old entry point is depthLayout');
});

test('by depth: a cell sits under what it uses (fewer crossings)', () => {
  // b2 comes before a2 on the page, but a2 uses a (column 0): a2 goes left
  const o = ['load', 'a', 'b', 'b2', 'a2'];
  const l = depthLayout(o, [e('load', 'a'), e('load', 'b'), e('b', 'b2'), e('a', 'a2')]);
  assert.ok(at(l).a2[1] < at(l).b2[1], JSON.stringify(at(l)));
});

test('by depth: a wide row wraps at maxColumns, and the rows below move down', () => {
  const l = depthLayout(order, edges, 2);
  assert.ok(Math.max(...l.places.map(p => p.column)) <= 1);
  const rows = ['a', 'b', 'c', 'd'].map(id => at(l)[id][0]);
  assert.deepEqual([...new Set(rows)].sort(), [1, 2]);
  assert.ok(at(l).a2[0] >= 3, 'the next row starts below the wrapped one');
});

test('around a cell: only what it needs above and what needs it below, by distance', () => {
  const l = aroundLayout(order, edges, 'a');
  assert.deepEqual(at(l), { load: [0, 0], a: [1, 0], a2: [2, 0] });
});

test('around a cell: a longer path puts a cell further up; no cell gives notebook order', () => {
  // x → y → z and x → z: around z, x is two rows up, y one
  const l = aroundLayout(['x', 'y', 'z'], [e('x', 'y'), e('y', 'z'), e('x', 'z')], 'z');
  assert.deepEqual(at(l), { x: [0, 0], y: [1, 0], z: [2, 0] });
  assert.equal(aroundLayout(order, edges, null).kind, 'page');
});

test('around a cell: a cycle ends, and a cell in it is placed once', () => {
  const l = aroundLayout(['p', 'q'], [e('p', 'q'), e('q', 'p')], 'p');
  assert.equal(l.places.length, 2);
});

test('by degree: most used first, or most inputs first; distinct cells counted, ties in page order', () => {
  // load is used by four cells; a and b by one each. Two names from load to a count once.
  const es = [...edges, e('load', 'a', ['y'])];
  const out = degreeLayout(order, es, 'out');
  const rows = l =>
    l.places
      .slice()
      .sort((p, q) => p.layer - q.layer)
      .map(p => p.id);
  assert.deepEqual(rows(out), ['load', 'a', 'b', 'c', 'd', 'a2', 'b2']);
  assert.equal(out.degree.get('load'), 4);
  assert.deepEqual(out.sections, [{ layer: 0, title: 'Most used first' }]);
  const inn = degreeLayout(order, es, 'in');
  // every cell but load uses one other: page order after it, load (none) last
  assert.deepEqual(rows(inn), ['a', 'b', 'c', 'd', 'a2', 'b2', 'load']);
  assert.ok(
    out.lanes.every(x => x >= 0),
    'every edge gets a lane'
  );
});

test('closeness: deterministic, no overlaps, joined cells nearer than unrelated ones, about as wide as asked', () => {
  // two clusters: a chain a1-a2-a3 and a chain b1-b2-b3, nothing between them
  const o = ['a1', 'b1', 'a2', 'b2', 'a3', 'b3'];
  const es = [e('a1', 'a2'), e('a2', 'a3'), e('b1', 'b2'), e('b2', 'b3')];
  const W = 132,
    H = 34;
  const l = forceLayout(o, es, W, H, 360);
  const again = forceLayout(o, es, W, H, 360);
  assert.deepEqual([...l.at], [...again.at], 'the same notebook, the same drawing');
  const p = id => l.at.get(id);
  for (let i = 0; i < o.length; i++)
    for (let j = i + 1; j < o.length; j++) {
      const [a, b] = [p(o[i]), p(o[j])];
      assert.ok(Math.abs(a.x - b.x) >= W || Math.abs(a.y - b.y) >= H, `${o[i]} and ${o[j]} overlap`);
    }
  const d = (x, y) => Math.hypot(p(x).x - p(y).x, p(x).y - p(y).y);
  const joined = (d('a1', 'a2') + d('a2', 'a3') + d('b1', 'b2') + d('b2', 'b3')) / 4;
  const apart = (d('a1', 'b1') + d('a2', 'b2') + d('a3', 'b3') + d('a1', 'b3')) / 4;
  assert.ok(joined < apart, `joined ${joined.toFixed(0)} < unrelated ${apart.toFixed(0)}`);
  const xs = o.map(id => p(id).x);
  assert.ok(Math.max(...xs) - Math.min(...xs) <= 360 * 2.5, 'not much wider than asked');
});

test('closeness: fast enough for a big notebook (300 cells)', () => {
  const o = Array.from({ length: 300 }, (_, i) => `c${i}`);
  const es = o.slice(1).map((id, i) => e(o[Math.floor(i / 3)], id));
  const t0 = performance.now();
  forceLayout(o, es, 132, 34, 360);
  assert.ok(performance.now() - t0 < 3000, `${Math.round(performance.now() - t0)} ms`);
});

// Examples: each rule and feature on a small notebook.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromFacts, fromKernel, Tracker, plan, previews, prerequisites, outOfOrder } from '../lib/graph/index.js';

const cell = (id, defines = [], uses = [], more = {}) => ({ id, defines, uses, effectful: false, ...more });
const edges = g => g.edges.map(e => `${e.from}->${e.to}:${e.kind}:${e.why.join(',')}`).sort();

/** run a cell the way the front end will: each step through the tracker */
function runAll(g, t, id, settings, changed = () => undefined) {
  const p = plan(g, t, id, settings);
  if ('refused' in p) return p;
  for (let c = p.next(); c !== undefined; c = p.next()) {
    t.ran(g, c, changed(c));
    p.ran(c);
  }
  return p;
}

test('page: a use refers to the nearest definition above', () => {
  const g = fromFacts(
    [cell('1', ['x']), cell('2', ['x'], ['x']), cell('3', [], ['x']), cell('4', ['y'], ['z'])],
    'page'
  );
  assert.deepEqual(edges(g), ['1->2:name:x', '2->3:name:x']);
  assert.deepEqual(g.problems, []);
});

test('unique: a second definition is a conflict and cannot run; a use may refer to a cell below', () => {
  const g = fromFacts([cell('1', [], ['x']), cell('2', ['x']), cell('3', ['x'])], 'unique');
  assert.deepEqual(edges(g), ['2->1:name:x']);
  assert.equal(g.problems[0].kind, 'conflict');
  assert.deepEqual(
    [g.problems[0].with, g.problems[0].names],
    [['2'], ['x']],
    'the cell it conflicts with, and the name'
  );
  assert.ok(g.blocked.has('3'));
  assert.ok('refused' in plan(g, new Tracker(), '3'));
  // rank follows dependencies, not the page
  assert.ok(g.rank.get('2') < g.rank.get('1'));
});

test('unique: cells that depend on each other form a cycle, and none of them runs', () => {
  const g = fromFacts([cell('1', ['a'], ['b']), cell('2', ['b'], ['a']), cell('3', [], ['a'])], 'unique');
  assert.deepEqual(
    g.problems.map(p => p.kind),
    ['cycle', 'cycle']
  );
  assert.deepEqual(
    g.problems.map(p => [p.cell, p.with]),
    [
      ['1', ['2']],
      ['2', ['1']]
    ]
  );
  assert.ok('refused' in plan(g, new Tracker(), '1'));
  // the cell that needs them may run, without them
  const p = plan(g, new Tracker(), '3');
  assert.equal(p.next(), '3');
});

test('handles: effectful cells touching the same handle depend on each other in page order, also through pure definitions', () => {
  const g = fromFacts(
    [
      cell('1', ['counter'], ['Ref.new'], { effectful: true, handles: ['counter'] }),
      cell('2', ['tick'], ['counter']), // pure: tick = Ref.modify (_ + 1) counter
      cell('3', [], ['tick'], { effectful: true }),
      cell('4', [], ['counter'], { effectful: true })
    ],
    'unique'
  );
  assert.deepEqual(edges(g), [
    '1->2:name:counter',
    '1->3:handle:counter',
    '1->4:name:counter',
    '2->3:name:tick',
    '3->4:handle:counter'
  ]);
});

test('global: every later cell that is not upstream of it depends on it', () => {
  const g = fromFacts(
    [cell('1', ['a']), cell('2', [], ['a'], { global: true }), cell('3'), cell('4', [], ['a'])],
    'page'
  );
  assert.deepEqual(edges(g), ['1->2:name:a', '1->4:name:a', '2->3:global:', '2->4:global:']);
});

test('errors: a cell that could not be analysed has no edges and says why', () => {
  const g = fromFacts([cell('1', ['x']), { id: '2', defines: [], uses: [], error: 'syntax error' }], 'page');
  assert.deepEqual(g.problems, [{ cell: '2', kind: 'error', message: 'syntax error' }]);
});

test('running a cell runs its stale prerequisites first and its pure dependents after; effectful ones go stale', () => {
  const g = fromFacts(
    [cell('1', ['x']), cell('2', ['y'], ['x']), cell('3', [], ['y'], { effectful: true }), cell('4', [], ['y'])],
    'page'
  );
  const t = new Tracker();
  // a fresh notebook: the cell and what it needs; cells that never ran wait for the user
  assert.deepEqual(runAll(g, t, '2').done, ['1', '2']);
  assert.deepEqual([...t.stale(g)], ['3', '4']);
  runAll(g, t, '3');
  runAll(g, t, '4');
  assert.deepEqual([...t.stale(g)], []);
  t.edited('1');
  assert.deepEqual([...t.stale(g)], ['1', '2', '3', '4']);
  assert.deepEqual(prerequisites(g, t, '2'), ['1']);
  assert.deepEqual(runAll(g, t, '1').done, ['1', '2', '4']);
});

test('modes: mark runs only the cell; prerequisites can be offered instead of run', () => {
  const g = fromFacts([cell('1', ['x']), cell('2', ['y'], ['x']), cell('3', [], ['y'])], 'page');
  const t = new Tracker();
  const r = runAll(g, t, '2', { mode: 'mark', prerequisites: 'offer' });
  assert.deepEqual(r.offered, ['1']);
  assert.deepEqual(r.done, ['2']);
  assert.deepEqual([...t.stale(g)], ['1', '2', '3']); // 2 ran, but its input never did
});

test('reports: a dependent whose inputs came out the same does not run', () => {
  const g = fromFacts([cell('1', ['x', 'y']), cell('2', [], ['x']), cell('3', [], ['y'])], 'page');
  const t = new Tracker();
  for (const c of ['1', '2', '3']) runAll(g, t, c);
  assert.deepEqual([...t.stale(g)], []);
  t.edited('1');
  const r = runAll(g, t, '1', undefined, c => (c === '1' ? ['y'] : []));
  assert.deepEqual(r.done, ['1', '3']);
  assert.deepEqual([...t.stale(g)], []);
});

test('previews: how many other cells running each cell would run', () => {
  const g = fromFacts([cell('1', ['x']), cell('2', ['y'], ['x']), cell('3', [], ['y'])], 'page');
  const t = new Tracker();
  assert.deepEqual(Object.fromEntries(previews(g, t)), { 1: 0, 2: 1, 3: 2 });
  runAll(g, t, '3');
  assert.deepEqual(Object.fromEntries(previews(g, t)), { 1: 2, 2: 1, 3: 0 });
});

test('a failed cell stops what depends on it', () => {
  const g = fromFacts([cell('1', ['x']), cell('2', ['y'], ['x']), cell('3', [], ['y'])], 'page');
  const t = new Tracker();
  const p = plan(g, t, '1');
  assert.equal(p.next(), '1');
  p.failed('1');
  assert.equal(p.next(), undefined);
});

test('a kernel that sends its graph: taken as given, cycles found here', () => {
  const g = fromKernel(
    ['1', '2', '3'],
    [
      { id: '1', effectful: false },
      { id: '2', effectful: false },
      { id: '3', effectful: false }
    ],
    [
      { from: '1', to: '2', kind: 'name', why: ['x'] },
      { from: '2', to: '3', kind: 'name', why: ['y'] },
      { from: '3', to: '2', kind: 'lens', why: ['z'] }
    ]
  );
  assert.deepEqual(
    g.problems.map(p => `${p.cell}:${p.kind}`),
    ['2:cycle', '3:cycle']
  );
});

test('last: what a cell saw, when it is not the definition above it', () => {
  const cells = [cell('1', ['x']), cell('2', [], ['x']), cell('3', ['x'])];
  assert.deepEqual(outOfOrder(cells, ['1', '2']), []);
  assert.deepEqual(outOfOrder(cells, ['1', '3', '2']), [{ cell: '2', name: 'x', saw: '3', expected: '1' }]);
});

// Properties: random notebooks, random edits and runs, checked against what a fresh run would give.
//
// The model: a cell's value for each name it defines is a function of its source version and the values
// of the names it uses (from the cells the graph says they come from). A fresh run computes every cell in
// the graph's order. The notebook runs cells only through plans. Versions count modulo 2, so an edit
// sometimes leaves a value as it was: that is what run reports are for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { fromFacts, fromKernel, Tracker, plan, previews, simulate, upstream, downstream } from '../lib/graph/index.js';

const NAMES = ['a', 'b', 'c', 'd', 'e'];
const RUNS = { numRuns: 400 };

const notebook = (opts = {}) =>
  fc.integer({ min: 1, max: 8 }).chain(n =>
    fc.tuple(
      ...Array.from({ length: n }, (_, i) =>
        fc.record({
          id: fc.constant(`c${i}`),
          defines: fc.subarray(NAMES, { maxLength: 2 }),
          uses: fc.subarray(NAMES, { maxLength: 3 }),
          effectful: opts.pure ? fc.constant(false) : fc.boolean(),
          handles: opts.handles ? fc.subarray(NAMES, { maxLength: 1 }) : fc.constant([]),
          global: opts.globals ? fc.boolean() : fc.constant(false)
        })
      )
    )
  );
const ops = fc.array(
  fc.record({ kind: fc.constantFrom('edit', 'run', 'run'), cell: fc.nat(7), report: fc.boolean() }),
  { maxLength: 25 }
);
const rule = fc.constantFrom('page', 'unique', 'last');
const settings = fc.record({
  mode: fc.constantFrom('off', 'mark', 'run'),
  prerequisites: fc.constantFrom('auto', 'offer', 'off')
});

/** a cell's values from its version and the values it sees */
function compute(g, cells, id, version, values) {
  const c = cells.find(x => x.id === id);
  const inputs = (g.up.get(id) ?? [])
    .filter(e => e.kind === 'name')
    .flatMap(e => e.why.map(n => `${n}=${values.get(e.from)?.get(n) ?? '?'}`))
    .sort()
    .join(';');
  return new Map(c.defines.map(n => [n, `${n}(${version % 2}|${inputs})`]));
}

function fresh(g, cells, versions) {
  const values = new Map();
  for (const id of [...g.rank.keys()].sort((a, b) => g.rank.get(a) - g.rank.get(b)))
    values.set(id, compute(g, cells, id, versions.get(id), values));
  return values;
}

const same = (a, b) => JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...(b ?? [])].sort());

/** a notebook session: the model's values, the tracker, and running through plans */
function session(cells, r) {
  const g = fromFacts(cells, r);
  const t = new Tracker();
  const versions = new Map(cells.map(c => [c.id, 0]));
  const values = new Map();
  const lastChanged = new Map();
  const run = (id, s, report) => {
    const p = plan(g, t, id, s);
    if ('refused' in p) return undefined;
    for (let c = p.next(); c !== undefined; c = p.next()) {
      const before = values.get(c);
      const after = compute(g, cells, c, versions.get(c), values);
      values.set(c, after);
      const changed = [...after.keys()].filter(n => before?.get(n) !== after.get(n));
      t.ran(g, c, report ? changed : undefined);
      lastChanged.set(c, changed);
      p.ran(c);
    }
    return p;
  };
  const edit = id => {
    versions.set(id, versions.get(id) + 1);
    t.edited(id);
  };
  return { g, t, versions, values, run, edit, lastChanged };
}

test('a cell that is not stale shows what a fresh run would show', async () => {
  await fc.assert(
    fc.property(notebook(), rule, ops, settings, (cells, r, os, s) => {
      const nb = session(cells, r);
      for (const o of os) {
        const id = cells[o.cell % cells.length].id;
        if (o.kind === 'edit') nb.edit(id);
        else nb.run(id, s, o.report);
        const ref = fresh(nb.g, cells, nb.versions);
        for (const c of cells)
          if (!nb.t.needsRun(nb.g, c.id))
            assert.ok(same(nb.values.get(c.id), ref.get(c.id)), `${c.id} is not stale but differs from a fresh run`);
      }
    }),
    RUNS
  );
});

test('after running a cell with its prerequisites, the cell and everything it needs are up to date', async () => {
  await fc.assert(
    fc.property(notebook(), rule, ops, (cells, r, os) => {
      const nb = session(cells, r);
      for (const o of os) {
        const id = cells[o.cell % cells.length].id;
        if (o.kind === 'edit') nb.edit(id);
        else if (nb.run(id, { mode: 'run', prerequisites: 'auto' }, o.report)) {
          const above = [...upstream(nb.g.up, id)].filter(u => !nb.g.blocked.has(u));
          for (const u of [id, ...above])
            assert.ok(!nb.t.needsRun(nb.g, u) || nb.g.blocked.has(u) || blockedAbove(nb.g, u));
        }
      }
    }),
    RUNS
  );
});

const blockedAbove = (g, id) => [...upstream(g.up, id)].some(u => g.blocked.has(u));

test('in a notebook of pure cells, editing and running one cell brings the whole notebook up to date', async () => {
  await fc.assert(
    fc.property(notebook({ pure: true }), fc.constantFrom('page', 'last'), ops, (cells, r, os) => {
      const nb = session(cells, r);
      for (const c of cells) nb.run(c.id, { mode: 'run', prerequisites: 'auto' }, false);
      assert.deepEqual([...nb.t.stale(nb.g)], []);
      for (const o of os) {
        const id = cells[o.cell % cells.length].id;
        nb.edit(id);
        nb.run(id, { mode: 'run', prerequisites: 'auto' }, o.report);
        assert.deepEqual([...nb.t.stale(nb.g)], [], 'something is still stale');
        const ref = fresh(nb.g, cells, nb.versions);
        for (const c of cells) assert.ok(same(nb.values.get(c.id), ref.get(c.id)));
      }
    }),
    RUNS
  );
});

test('a run follows the dependencies: whatever a cell depends on runs before it', async () => {
  await fc.assert(
    fc.property(notebook({ handles: true, globals: true }), rule, fc.nat(7), settings, (cells, r, k, s) => {
      const nb = session(cells, r);
      const p = nb.run(cells[k % cells.length].id, s, false);
      if (!p) return;
      const at = new Map(p.done.map((c, i) => [c, i]));
      for (const e of nb.g.edges) if (at.has(e.from) && at.has(e.to)) assert.ok(at.get(e.from) < at.get(e.to));
      // every cell that ran is the cell, one it needs, or downstream of one that ran before it
      const id = cells[k % cells.length].id;
      const above = upstream(nb.g.up, id);
      p.done.forEach((c, i) =>
        assert.ok(c === id || above.has(c) || p.done.slice(0, i).some(d => downstream(nb.g.down, d).has(c)))
      );
      assert.equal(new Set(p.done).size, p.done.length, 'a cell ran twice');
    }),
    RUNS
  );
});

test('the preview counts exactly the cells a run without reports runs', async () => {
  await fc.assert(
    fc.property(notebook(), rule, ops, settings, (cells, r, os, s) => {
      const nb = session(cells, r);
      for (const o of os) {
        const id = cells[o.cell % cells.length].id;
        if (o.kind === 'edit') {
          nb.edit(id);
          continue;
        }
        const expected = previews(nb.g, nb.t, s).get(id);
        const p = nb.run(id, s, false);
        if (p) assert.equal(p.done.length - 1, expected);
      }
    }),
    RUNS
  );
});

test('run reports only ever leave cells out, never add any', async () => {
  await fc.assert(
    fc.property(notebook(), rule, ops, (cells, r, os) => {
      const nb = session(cells, r);
      for (const o of os) {
        const id = cells[o.cell % cells.length].id;
        if (o.kind === 'edit') {
          nb.edit(id);
          continue;
        }
        const without = new Set(simulate(nb.g, nb.t, id));
        const p = nb.run(id, undefined, true);
        if (p) for (const c of p.done) assert.ok(without.has(c));
      }
    }),
    RUNS
  );
});

test('page and last: every name edge comes from the nearest definition above', async () => {
  await fc.assert(
    fc.property(notebook(), fc.constantFrom('page', 'last'), (cells, r) => {
      const g = fromFacts(cells, r);
      const pos = new Map(cells.map((c, i) => [c.id, i]));
      const expected = new Set();
      cells.forEach((c, j) => {
        for (const n of c.uses)
          for (let i = j - 1; i >= 0; i--)
            if (cells[i].defines.includes(n)) {
              expected.add(`${cells[i].id}>${c.id}>${n}`);
              break;
            }
      });
      const got = new Set(
        g.edges.filter(e => e.kind === 'name').flatMap(e => e.why.map(n => `${e.from}>${e.to}>${n}`))
      );
      assert.deepEqual([...got].sort(), [...expected].sort());
      for (const e of g.edges) assert.ok(pos.get(e.from) < pos.get(e.to));
      assert.equal(g.blocked.size, 0);
    }),
    RUNS
  );
});

test('unique: a conflict exactly where a name is defined twice; every cycle is reported; the rest has an order', async () => {
  await fc.assert(
    fc.property(notebook({ handles: true, globals: true }), cells => {
      const g = fromFacts(cells, 'unique');
      const conflicted = new Set(g.problems.filter(p => p.kind === 'conflict').map(p => p.cell));
      const seen = new Set();
      for (const c of cells) {
        const again = c.defines.some(n => seen.has(n));
        assert.equal(conflicted.has(c.id), again);
        c.defines.forEach(n => seen.add(n));
      }
      // every cell not blocked has a rank, and every edge between ranked cells goes forward
      for (const c of cells) assert.equal(g.rank.has(c.id), !g.blocked.has(c.id));
      for (const e of g.edges)
        if (g.rank.has(e.from) && g.rank.has(e.to)) assert.ok(g.rank.get(e.from) < g.rank.get(e.to));
      // a cell in a cycle reaches itself
      for (const p of g.problems.filter(p => p.kind === 'cycle'))
        assert.ok(downstream(g.down, p.cell).has(p.cell) || reaches(g, p.cell));
    }),
    RUNS
  );
});

const reaches = (g, id) => [...downstream(g.down, id)].some(d => downstream(g.down, d).has(id));

test('a graph sent by a kernel plans like the same graph built from facts', async () => {
  await fc.assert(
    fc.property(notebook({ handles: true, globals: true }), rule, fc.nat(7), (cells, r, k) => {
      const a = fromFacts(cells, r);
      const b = fromKernel(
        cells.map(c => c.id),
        cells.map(c => ({ id: c.id, effectful: c.effectful })),
        a.edges,
        a.problems.filter(p => p.kind === 'conflict')
      );
      const id = cells[k % cells.length].id;
      assert.deepEqual(simulate(b, new Tracker(), id), simulate(a, new Tracker(), id));
    }),
    RUNS
  );
});

test('with reports, a dependent runs only if something it uses changed', async () => {
  await fc.assert(
    fc.property(notebook(), rule, ops, (cells, r, os) => {
      const nb = session(cells, r);
      for (const o of os) {
        const id = cells[o.cell % cells.length].id;
        if (o.kind === 'edit') {
          nb.edit(id);
          continue;
        }
        const above = upstream(nb.g.up, id);
        const p = nb.run(id, undefined, true);
        if (!p) continue;
        p.done.forEach((c, i) => {
          if (c === id || above.has(c)) return;
          const before = new Set(p.done.slice(0, i));
          const why = (nb.g.up.get(c) ?? []).some(
            e => before.has(e.from) && (e.kind !== 'name' || e.why.some(n => nb.lastChanged.get(e.from).includes(n)))
          );
          assert.ok(why, `${c} ran though nothing it uses changed`);
        });
      }
    }),
    RUNS
  );
});

// End-to-end: a built JupyterLite site (build-site.sh), served, opened in headless Chrome.
//   python3 -m http.server 8811 -d /tmp/site &
//   node test/e2e/run.mjs 8811 quiri [--mobile] [--shots DIR]
import assert from 'node:assert/strict';
import { browser, sleep } from './cdp.mjs';

const [port, scenario] = process.argv.slice(2);
const mobile = process.argv.includes('--mobile');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const b = await browser({ port: 9300 + (Number(port) % 50), ...(mobile ? { width: 390, height: 844, mobile } : {}) });

// helpers that run in the page
const PAGE = `
window.T = {
  app: () => window.jupyterapp,
  panel: path => [...window.jupyterapp.shell.widgets('main')].find(w => w.context?.path === path),
  nb: path => window.jupyterlabReactive.get(T.panel(path)),
  cells: path => T.panel(path).content.widgets,
  state: path => {
    const p = T.panel(path), nb = T.nb(path);
    return {
      status: nb.status,
      mode: nb.settings.mode,
      cells: p.content.widgets.map((c, i) => ({
        i: i + 1,
        count: c.model.executionCount ?? null,
        out: (c.model.outputs ? [...Array(c.model.outputs.length).keys()].map(k => {
          const o = c.model.outputs.get(k).toJSON(); const t = o.text ?? o.data?.['text/plain'] ?? o.evalue ?? ''; return Array.isArray(t) ? t.join('') : t;
        }).join('') : '').trim(),
        stale: c.hasClass('jp-reactive-stale'),
        note: c.node.querySelector('.jp-InputPrompt')?.getAttribute('data-reactive') ?? '',
        line: c.node.querySelector('.jp-reactive-line')?.textContent ?? ''
      }))
    };
  },
  run: async (path, i) => {
    const p = T.panel(path);
    p.content.activeCellIndex = i - 1;
    await window.jupyterapp.commands.execute('notebook:run-cell');
  },
  edit: (path, i, src) => T.cells(path)[i - 1].model.sharedModel.setSource(src),
  busy: path => {
    const p = T.panel(path);
    return p.sessionContext.session?.kernel?.status !== 'idle' ||
      p.content.widgets.some(c => c.model.executionState === 'running' || c.node.querySelector('.jp-InputPrompt')?.textContent.includes('*'));
  }
};
'ok'`;

async function open(path, kernel) {
  await b.send('Page.navigate', { url: `http://127.0.0.1:${port}/lab/index.html` });
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    if (await b.eval('!!(window.jupyterapp && window.jupyterlabReactive && window.jupyterapp.started !== undefined)'))
      break;
  }
  await b.eval(PAGE);
  await b.eval(
    `window.jupyterapp.commands.execute('docmanager:open', {path: ${JSON.stringify(path)}, factory: 'Notebook', kernel: {name: ${JSON.stringify(kernel)}}}).then(() => 1)`
  );
  for (let i = 0; i < 240; i++) {
    await sleep(500);
    const s = await b.eval(`(() => { try { return T.nb(${JSON.stringify(path)}).status } catch { return null } })()`);
    if (s === 'on' || s === 'none' || s === 'unsupported') return s;
  }
  throw new Error('the kernel never answered');
}

async function settle(path) {
  let quiet = 0;
  for (let i = 0; i < 240 && quiet < 4; i++) {
    await sleep(250);
    quiet = (await b.eval(`T.busy(${JSON.stringify(path)})`)) ? 0 : quiet + 1;
  }
  await sleep(400); // debounced updates
}
const state = path => b.eval(`T.state(${JSON.stringify(path)})`);
const run = async (path, i) => {
  await b.eval(`T.run(${JSON.stringify(path)}, ${i})`);
  await settle(path);
  return state(path);
};
const edit = async (path, i, src) => {
  await b.eval(`T.edit(${JSON.stringify(path)}, ${i}, ${JSON.stringify(src)})`);
  await sleep(600);
  return state(path);
};
const shot = async name => shots && b.screenshot(`${shots}/${name}${mobile ? '-phone' : ''}.png`);
const step = (name, s) =>
  console.log(
    `-- ${name}\n` +
      s.cells
        .map(
          c =>
            `  [${c.i}] count=${c.count} ${c.stale ? 'STALE ' : ''}${c.note ? `(${c.note}) ` : ''}${c.out ? `out=${JSON.stringify(c.out)} ` : ''}${c.line ? `| ${c.line}` : ''}`
        )
        .join('\n')
  );

async function quiri() {
  const nb = 'quiri.ipynb';
  assert.equal(await open(nb, 'quiri'), 'on');
  let s = await state(nb);
  assert.equal(s.mode, 'run');
  step('opened', s);

  // a fresh notebook: running cell 3 runs what it needs first
  s = await run(nb, 3);
  step('run [3]', s);
  assert.ok(s.cells[0].count && s.cells[1].count && s.cells[2].count, 'cells 1 and 2 ran first');
  assert.ok(s.cells[0].count < s.cells[1].count && s.cells[1].count < s.cells[2].count);
  assert.equal(s.cells[3].count, null, 'cell 4 never ran: it waits');
  assert.equal(s.cells[4].count, null);

  s = await run(nb, 4);
  assert.equal(s.cells[3].out, '21');

  // an edit marks the cell and what depends on it
  s = await edit(nb, 1, 'x := 3');
  step('edit [1]', s);
  assert.deepEqual(
    s.cells.map(c => c.stale),
    [true, true, true, true, false]
  );

  // running it runs the pure dependents; the effectful one is marked stale
  const before = s.cells[2].count;
  s = await run(nb, 1);
  step('run [1]', s);
  assert.ok(s.cells[2].count > before, 'cell 3 ran again');
  assert.equal(s.cells[3].out, '21', 'cell 4 kept its output');
  assert.ok(s.cells[3].stale, 'cell 4 is stale (it prints)');
  assert.ok(!s.cells[0].stale && !s.cells[1].stale && !s.cells[2].stale);
  s = await run(nb, 4);
  assert.equal(s.cells[3].out, '31');

  // previews: running cell 1 would run 2 and 3
  assert.equal(s.cells[0].note, '+2');

  // a change that keeps the value: the kernel reports nothing changed, nothing else runs
  const counts = s.cells.map(c => c.count);
  s = await edit(nb, 1, 'x := 1 + 2');
  s = await run(nb, 1);
  step('run [1], same value', s);
  assert.equal(s.cells[1].count, counts[1], 'cell 2 did not run: x is still 3');
  assert.ok(s.cells.every(c => !c.stale));

  // the view: lines under the cells, and the graph (its own command)
  await b.eval(`window.jupyterapp.commands.execute('reactive:toggle-view')`);
  await b.eval(`window.jupyterapp.commands.execute('reactive:graph')`);
  await sleep(500);
  s = await state(nb);
  step('view on', s);
  assert.match(s.cells[1].line, /uses x ← #1/);
  assert.match(s.cells[1].line, /used by #3/);
  const nodes = await b.eval(`document.querySelectorAll('#jp-reactive-panel .jp-reactive-node').length`);
  assert.equal(nodes, 5);
  await b.eval(`T.panel('${nb}').content.activeCellIndex = 1`);
  await sleep(300);
  await shot('quiri-view');

  // mode mark: dependents are only marked
  await b.eval(`window.jupyterapp.commands.execute('reactive:cycle-mode')`); // run -> off
  await b.eval(`window.jupyterapp.commands.execute('reactive:cycle-mode')`); // off -> mark
  s = await state(nb);
  assert.equal(s.mode, 'mark');
  await edit(nb, 1, 'x := 4');
  const c3 = s.cells[2].count;
  s = await run(nb, 1);
  step('mode mark, run [1]', s);
  assert.equal(s.cells[2].count, c3, 'cell 3 did not run in mode mark');
  assert.ok(s.cells[1].stale && s.cells[2].stale && s.cells[3].stale);
}

async function purescript() {
  const nb = 'purescript.ipynb';
  assert.equal(await open(nb, 'purescript'), 'on');
  let s = await state(nb);
  assert.equal(s.mode, 'off', 'the purescript kernel suggests off');
  await b.eval(`window.jupyterapp.commands.execute('reactive:cycle-mode')`); // off -> mark
  await b.eval(`window.jupyterapp.commands.execute('reactive:cycle-mode')`); // mark -> run
  // run every cell once: effects and handles are known after a cell compiled
  await b.eval(
    `(T.panel('${nb}').content.activeCellIndex = 0, window.jupyterapp.commands.execute('notebook:run-all-cells'))`
  );
  await settle(nb);
  await sleep(1500);
  await settle(nb);
  await b.eval(`window.jupyterapp.commands.execute('reactive:toggle-view')`);
  await sleep(500);
  s = await state(nb);
  step('ran all, view on', s);
  assert.equal(s.cells[6].out, '20');
  assert.ok(s.cells.every(c => !c.stale));
  assert.match(s.cells[5].line, /counter after #4/, 'tick runs after the cell that made the counter');
  assert.match(s.cells[6].line, /counter after #6/, 'reading the counter comes after tick');

  // x changes: the pure cells that use it run again; the effect cells are marked stale
  await edit(nb, 2, 'x = 3');
  const before = s.cells.map(c => c.count);
  s = await run(nb, 2);
  step('x = 3, run #2', s);
  assert.ok(s.cells[2].count > before[2], 'y ran again');
  assert.ok(s.cells[4].count > before[4], 'tick (a definition) ran again');
  assert.equal(s.cells[3].count, before[3], 'the counter was not made again');
  assert.ok(s.cells[5].stale && s.cells[6].stale, 'the effect cells are stale');
  // running tick: the read after it is stale until it runs too
  s = await run(nb, 6);
  assert.ok(s.cells[6].stale);
  s = await run(nb, 7);
  step('run #6 and #7', s);
  assert.equal(s.cells[6].out, '50');
  assert.ok(s.cells.every(c => !c.stale));

  // a second definition of x: a conflict, and the kernel refuses the cell
  s = await edit(nb, 3, 'x = 5');
  await sleep(800);
  const blocked = await b.eval(`T.cells('${nb}')[2].hasClass('jp-reactive-blocked')`);
  assert.ok(blocked, 'the cell that defines x again is marked');
  s = await run(nb, 3);
  step('x = 5 in #3', s);
  assert.match(s.cells[2].out + s.cells[2].line, /already defined/);
  await shot('purescript');
}

try {
  if (scenario === 'quiri') await quiri();
  else if (scenario === 'purescript') await purescript();
  else throw new Error(`unknown scenario ${scenario}`);
  if (b.logs.length) console.log('page errors:\n' + b.logs.join('\n'));
  console.log(`ok ${scenario}${mobile ? ' (phone)' : ''}`);
} catch (e) {
  console.log('FAILED', e.message);
  if (b.logs.length) console.log('page errors:\n' + b.logs.join('\n'));
  await shot(`${scenario}-failed`);
  process.exitCode = 1;
} finally {
  b.close();
}

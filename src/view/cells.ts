// What the notebook shows on its cells: stale marks, the +N preview, the line of dependencies under
// each cell (when the view is on), and the cells upstream and downstream of the active one.
import type { Cell } from '@jupyterlab/cells';
import { downstream, upstream } from '../graph/index.js';
import type { ReactiveNotebook } from '../notebook.js';

const STALE = 'jp-reactive-stale';
const BLOCKED = 'jp-reactive-blocked';
const UP = 'jp-reactive-up';
const DOWN = 'jp-reactive-down';
const LINE = 'jp-reactive-line';
const VIEW = 'jp-reactive-view';
const METADATA = 'reactive';

export function viewOn(nb: ReactiveNotebook): boolean {
  const m = nb.panel.content.model?.getMetadata(METADATA) as { view?: boolean } | undefined;
  return !!m?.view;
}

export function setView(nb: ReactiveNotebook, on: boolean): void {
  const model = nb.panel.content.model;
  if (!model) return;
  const m = (model.getMetadata(METADATA) ?? {}) as Record<string, unknown>;
  model.setMetadata(METADATA, { ...m, view: on });
  render(nb);
}

/** "#3": a cell by its place among the code cells */
export const ref = (nb: ReactiveNotebook, id: string) => `#${nb.label(id)}`;

/** Select a cell and scroll to it. */
export function select(nb: ReactiveNotebook, id: string): void {
  const index = nb.panel.content.widgets.findIndex(c => c.model.id === id);
  if (index < 0) return;
  nb.panel.content.activeCellIndex = index;
  void nb.panel.content.scrollToItem(index);
}

export function render(nb: ReactiveNotebook): void {
  const g = nb.graph;
  const on = viewOn(nb);
  nb.panel.toggleClass(VIEW, on);
  const stale = nb.stale();
  const active = nb.panel.content.activeCell?.model.id;
  const up = g && active ? upstream(g.up, active) : new Set<string>();
  const down = g && active ? downstream(g.down, active) : new Set<string>();
  for (const cell of nb.panel.content.widgets as readonly Cell[]) {
    const id = cell.model.id;
    const code = cell.model.type === 'code';
    cell.toggleClass(STALE, code && stale.has(id));
    cell.toggleClass(BLOCKED, code && !!g?.blocked.has(id));
    cell.toggleClass(UP, on && up.has(id));
    cell.toggleClass(DOWN, on && down.has(id));
    const prompt = cell.node.querySelector('.jp-InputPrompt');
    if (prompt) {
      const n = nb.previews.get(id) ?? 0;
      const note = [stale.has(id) ? 'stale' : '', n > 0 ? `+${n}` : ''].filter(Boolean).join(' ');
      if (note && code) prompt.setAttribute('data-reactive', note);
      else prompt.removeAttribute('data-reactive');
      prompt.setAttribute('title', n > 0 ? `running this cell also runs ${n} other cell${n > 1 ? 's' : ''}` : '');
    }
    cell.node.querySelector(`:scope > .${LINE}`)?.remove();
    if (code && g) {
      const line = lineOf(nb, id, on);
      if (line) cell.node.insertBefore(line, cell.node.querySelector(':scope > .jp-Cell-outputWrapper'));
    }
  }
}

/** "uses x ← #3 · used by #5 #8 · ⚡ counter after #4", and problems: always; the rest when the view is on */
function lineOf(nb: ReactiveNotebook, id: string, on: boolean): HTMLElement | undefined {
  const g = nb.graph!;
  const parts: (string | Node)[][] = [];
  const link = (target: string) => {
    const a = document.createElement('span');
    a.className = `${LINE}-ref`;
    a.textContent = ref(nb, target);
    a.title = 'go to the cell';
    a.onclick = e => {
      e.stopPropagation();
      select(nb, target);
    };
    return a;
  };
  for (const p of g.problems.filter(p => p.cell === id)) parts.push([`${p.kind === 'error' ? '' : '⛔ '}${p.message}`]);
  for (const w of nb.outOfOrder.filter(w => w.cell === id))
    parts.push([
      `saw ${w.name} from `,
      link(w.saw),
      w.expected ? `, not from ` : ', below it',
      ...(w.expected ? [link(w.expected), ' above it'] : [])
    ]);
  if (nb.offered.length && nb.panel.content.activeCell?.model.id === id) {
    const button = document.createElement('button');
    button.className = `${LINE}-button`;
    button.textContent = 'run them';
    button.onclick = e => {
      e.stopPropagation();
      void nb.runPrerequisites(id);
    };
    parts.push(['needs ', ...nb.offered.flatMap((c, i) => [i ? ' ' : '', link(c)]), ' first ', button]);
  }
  if (on) {
    const into = (g.up.get(id) ?? []).filter(e => e.kind === 'name');
    if (into.length)
      parts.push(['uses ', ...into.flatMap((e, i) => [i ? ', ' : '', `${e.why.join(', ')} ← `, link(e.from)])]);
    const out = (g.down.get(id) ?? []).filter(e => e.kind === 'name');
    if (out.length) parts.push(['used by ', ...out.flatMap((e, i) => [i ? ' ' : '', link(e.to)])]);
    const after = (g.up.get(id) ?? []).filter(e => e.kind === 'handle');
    const before = (g.down.get(id) ?? []).filter(e => e.kind === 'handle');
    if (after.length || before.length)
      parts.push([
        '⚡ ',
        ...after.flatMap((e, i) => [i ? ', ' : '', `${e.why.join(', ')} after `, link(e.from)]),
        after.length && before.length ? ', ' : '',
        ...before.flatMap((e, i) => [i ? ', ' : '', `${e.why.join(', ')} before `, link(e.to)])
      ]);
    else if (g.nodes.get(id)?.effectful && nb.hello?.effects) parts.push(['⚡ effect']);
    const globals = (g.up.get(id) ?? []).filter(e => e.kind === 'global');
    if (globals.length) parts.push(['after ', ...globals.flatMap((e, i) => [i ? ' ' : '', link(e.from)])]);
  }
  if (!parts.length) return undefined;
  const div = document.createElement('div');
  div.className = LINE;
  parts.forEach((p, i) => {
    if (i) div.append('  ·  ');
    div.append(...p);
  });
  return div;
}

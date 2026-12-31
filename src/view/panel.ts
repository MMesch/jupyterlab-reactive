// The cell graph: the current notebook's cells top-down, in the side panel on a wide screen and full
// screen on a phone. Tap a cell to see what it needs and what needs it, with its code, its output, the
// names going in and out, and buttons to go to it or run it; find a name to see where it's defined and
// used. Drawing after jupyterlite-purescript-kernel's dependency panel (BSD-3, same author).
import type { CodeCell } from '@jupyterlab/cells';
import { Widget } from '@lumino/widgets';
import { downstream, upstream } from '../graph/index.js';
import type { ReactiveNotebook } from '../notebook.js';
import { LAYOUTS, LayoutKind, aroundLayout, depthLayout, pageLayout } from './layout.js';
import { ref } from './cells.js';

const SVG = 'http://www.w3.org/2000/svg';
/** room per lane of arcs (notebook order) */
const LANE = 9;
const KIND_KEY = 'jupyterlab-reactive:graph-layout';

function loadKind(): LayoutKind {
  try {
    const k = window.localStorage.getItem(KIND_KEY);
    if (LAYOUTS.some(l => l.kind === k)) return k as LayoutKind;
  } catch {
    // no storage here: the default
  }
  return 'page';
}

function saveKind(k: LayoutKind): void {
  try {
    window.localStorage.setItem(KIND_KEY, k);
  } catch {
    // no storage here: not remembered
  }
}

/** For each code cell, the nearest markdown heading above it (its last heading line). */
function headingsOf(nb: ReactiveNotebook): (id: string) => string | undefined {
  const under = new Map<string, string>();
  let current: string | undefined;
  for (const cell of nb.panel.content.widgets) {
    const m = cell.model;
    if (m.type === 'markdown') {
      const heads = m.sharedModel
        .getSource()
        .split('\n')
        .filter(l => /^#{1,6}\s/.test(l));
      if (heads.length) current = heads[heads.length - 1].replace(/^#+\s*/, '').trim();
    } else if (current) {
      under.set(m.id, current);
    }
  }
  return id => under.get(id);
}
const W = 132,
  H = 34,
  GAP_X = 20,
  GAP_Y = 46,
  PAD = 16;

/** What the panel asks of the app: leaving it, and going to a cell. */
export interface IGraphHost {
  /** back to the notebook (full screen only) */
  back(nb: ReactiveNotebook): void;
  /** select a cell and show it in the notebook */
  go(nb: ReactiveNotebook, id: string): void;
}

/** A cell's state, for its node and card. */
export interface CellState {
  running: boolean;
  error: boolean;
  stale: boolean;
  neverRun: boolean;
  blocked: boolean;
  effect: boolean;
  problems: string[];
  /** other cells a run would run too (the +N) */
  plus: number;
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export class GraphPanel extends Widget {
  private nb: ReactiveNotebook | null = null;
  /** the cell the graph is about: its card is open, and what it needs and what needs it are lit */
  private focus: string | null = null;
  private lastActive: string | null = null;
  private query = '';
  private scale = 1;
  /** how cells are placed (the picker in the bar; remembered in this browser) */
  private kind: LayoutKind = loadKind();
  private picker = h('select', 'jp-reactive-layout');
  private scrollToFocus = false;
  private _full = false;

  private bar = h('div', 'jp-reactive-bar');
  private backButton = h('button', 'jp-reactive-back');
  private find = h('input', 'jp-reactive-find');
  private found = h('div', 'jp-reactive-found');
  private canvas = h('div', 'jp-reactive-canvas');
  private card = h('div', 'jp-reactive-card');

  constructor(private host: IGraphHost) {
    super();
    this.id = 'jp-reactive-panel';
    this.addClass('jp-reactive-panel');
    this.title.label = 'Cell graph';
    this.title.caption = 'How the cells of this notebook depend on each other';
    this.title.closable = true;

    this.backButton.type = 'button';
    this.backButton.onclick = () => this.nb && this.host.back(this.nb);
    this.find.type = 'search';
    this.find.placeholder = 'Find a name';
    this.find.setAttribute('aria-label', 'Find a name: where it is defined and used');
    this.find.oninput = () => {
      this.query = this.find.value.trim();
      this.update();
    };
    const zoom = (f: number, label: string, text: string) => {
      const b = h('button', 'jp-reactive-zoom', text);
      b.type = 'button';
      b.title = label;
      b.setAttribute('aria-label', label);
      b.onclick = () => {
        this.scale = Math.min(2, Math.max(0.5, Math.round(this.scale * f * 100) / 100));
        this.update();
      };
      return b;
    };
    for (const l of LAYOUTS) {
      const o = h('option', '', l.label);
      o.value = l.kind;
      o.title = l.caption;
      this.picker.append(o);
    }
    this.picker.value = this.kind;
    this.picker.title = 'Layout';
    this.picker.setAttribute('aria-label', 'Layout of the graph');
    this.picker.onchange = () => {
      this.kind = this.picker.value as LayoutKind;
      saveKind(this.kind);
      this.scrollToFocus = true;
      this.update();
    };
    this.bar.append(
      this.backButton,
      this.find,
      this.picker,
      zoom(1 / 1.25, 'Zoom out', '−'),
      zoom(1.25, 'Zoom in', '+')
    );
    this.node.append(this.bar, this.found, this.canvas, this.card);
  }

  /** Full screen (a phone): a bar with the way back to the notebook. */
  get fullScreen(): boolean {
    return this._full;
  }
  set fullScreen(on: boolean) {
    this._full = on;
    this.toggleClass('jp-reactive-full', on);
  }

  showNotebook(nb: ReactiveNotebook | null): void {
    if (nb !== this.nb) {
      this.nb = nb;
      this.focus = null;
      this.lastActive = null;
      this.scrollToFocus = true;
    }
    this.update();
  }

  /** Show a cell: its card, and the graph scrolled to it. */
  focusOn(id: string | null): void {
    this.focus = id;
    this.scrollToFocus = true;
    this.update();
  }

  /** The cell whose card is open, if any. */
  get focused(): string | null {
    return this.focus;
  }

  protected onAfterShow(): void {
    this.scrollToFocus = true;
    this.update();
  }

  protected onUpdateRequest(): void {
    const nb = this.nb;
    this.canvas.textContent = '';
    this.found.textContent = '';
    this.card.textContent = '';
    this.card.hidden = true;
    this.found.hidden = true;
    this.backButton.textContent = `‹ ${nb?.panel.title.label || 'Notebook'}`;
    this.backButton.title = 'Back to the notebook';
    const note = (text: string) => this.canvas.appendChild(h('p', 'jp-reactive-note', text));
    if (!nb) return void note('Open a notebook to see how its cells depend on each other.');
    if (nb.status === 'none')
      return void note(
        "This notebook's kernel does not report what its cells define and use. For Python, load the analyser: %load_ext jupyterlab_reactive"
      );
    if (nb.status === 'unsupported')
      return void note(`This kernel speaks protocol ${nb.unsupported?.join(', ')}: update jupyterlab-reactive.`);
    if (!nb.graph) return void note('Waiting for the kernel…');
    const order = nb.order;
    if (!order.length) return void note('No code cells yet.');

    // The focus follows the notebook's active cell when that changes (a tap in the graph on a wide
    // screen selects the cell too); on a phone a tap in the graph moves only the focus.
    const active = nb.panel.content.activeCell?.model.id ?? null;
    if (active !== this.lastActive) {
      this.lastActive = active;
      if (active && order.includes(active)) {
        this.focus = active;
      }
    }
    if (this.focus && !order.includes(this.focus)) this.focus = null;

    const matches = this.findName(nb);
    this.canvas.appendChild(this.svg(nb, order, matches));
    if (this.focus) this.fillCard(nb, this.focus);
    if (this.scrollToFocus && this.focus) {
      this.scrollToFocus = false;
      const el = this.canvas.querySelector<SVGGElement>(`[data-cell="${CSS.escape(this.focus)}"]`);
      el?.scrollIntoView?.({ block: 'center', inline: 'center' });
    }
  }

  /** what a cell is doing and how it stands */
  state(nb: ReactiveNotebook, id: string): CellState {
    const g = nb.graph!;
    const cell = nb.widget(id) as CodeCell | undefined;
    let error = false;
    const outputs = cell?.model.outputs;
    if (outputs) for (let i = 0; i < outputs.length; i++) if (outputs.get(i).type === 'error') error = true;
    return {
      running: nb.isRunning(id),
      error,
      stale: nb.stale().has(id),
      neverRun: !nb.hasRun(id) && !cell?.model.executionCount,
      blocked: g.blocked.has(id),
      effect: !!(g.nodes.get(id)?.effectful && nb.hello?.effects),
      problems: g.problems.filter(p => p.cell === id).map(p => p.message),
      plus: nb.previews.get(id) ?? 0
    };
  }

  /** The search: an exact name lights the cells that define and use it; otherwise names to pick from. */
  private findName(nb: ReactiveNotebook): { defs: Set<string>; uses: Set<string> } {
    const defs = new Set<string>(),
      uses = new Set<string>();
    const q = this.query;
    if (!q) return { defs, uses };
    this.found.hidden = false;
    const names = new Set<string>();
    for (const id of nb.order) {
      const f = nb.factsOf(id);
      if (!f) continue;
      f.defines.forEach(n => names.add(n));
      f.uses.forEach(n => names.add(n));
      if (f.defines.includes(q)) defs.add(id);
      if (f.uses.includes(q)) uses.add(id);
    }
    if (!defs.size && !uses.size) {
      const like = [...names]
        .filter(n => n.toLowerCase().startsWith(q.toLowerCase()))
        .sort()
        .slice(0, 12);
      if (!like.length) {
        this.found.textContent = `No cell defines or uses “${q}”.`;
      } else {
        for (const n of like) {
          const b = h('button', 'jp-reactive-chip', n);
          b.type = 'button';
          b.onclick = () => this.setQuery(n);
          this.found.append(b);
        }
      }
      return { defs, uses };
    }
    const strong = h('code', 'jp-reactive-name', q);
    this.found.append(strong, ' — ');
    this.found.append(...this.refs(nb, 'defined in ', [...defs], 'not defined here'));
    this.found.append(' · ', ...this.refs(nb, 'used in ', [...uses], 'not used'));
    return { defs, uses };
  }

  setQuery(q: string): void {
    this.find.value = q;
    this.query = q;
    this.update();
  }

  /** "label #2, #5" with links that focus each cell, or `none` */
  private refs(nb: ReactiveNotebook, label: string, ids: string[], none: string): (string | Node)[] {
    if (!ids.length) return [none];
    return [label, ...ids.flatMap((id, i) => [i ? ', ' : '', this.link(nb, id)])];
  }

  private link(nb: ReactiveNotebook, id: string): HTMLElement {
    const a = h('button', 'jp-reactive-ref', ref(nb, id));
    a.type = 'button';
    a.title = 'show this cell in the graph';
    a.onclick = () => this.focusOn(id);
    return a;
  }

  /** The card of the focused cell: state, code, output, names in and out, Go to and Run. */
  private fillCard(nb: ReactiveNotebook, id: string): void {
    const g = nb.graph!;
    const f = nb.factsOf(id);
    const s = this.state(nb, id);
    const card = this.card;
    card.hidden = false;
    card.dataset.cell = id;

    const head = h('div', 'jp-reactive-card-head');
    head.append(h('span', 'jp-reactive-card-ref', ref(nb, id)));
    if (f?.defines.length) head.append(h('span', 'jp-reactive-card-defines', `defines ${f.defines.join(', ')}`));
    const close = h('button', 'jp-reactive-card-close', '×');
    close.type = 'button';
    close.title = 'Close';
    close.setAttribute('aria-label', 'Close');
    close.onclick = () => {
      this.focus = null;
      this.update();
    };
    head.append(close);
    card.append(head);

    const words = [
      s.running ? 'running' : '',
      s.error ? 'stopped with an error' : '',
      s.stale ? 'stale: its inputs or code changed since it ran' : '',
      s.neverRun && !s.running ? 'not run yet' : '',
      s.blocked ? 'blocked' : '',
      s.effect ? '⚡ has effects (not re-run by itself)' : '',
      s.plus ? `running it also runs ${s.plus} other cell${s.plus > 1 ? 's' : ''}` : ''
    ].filter(Boolean);
    for (const p of s.problems) words.push(`⛔ ${p}`);
    if (words.length) card.append(h('div', 'jp-reactive-card-state', words.join(' · ')));

    const source = nb.widget(id)?.model.sharedModel.getSource() ?? '';
    const lines = source.split('\n');
    const code = h('pre', 'jp-reactive-card-code', lines.slice(0, 4).join('\n') + (lines.length > 4 ? '\n…' : ''));
    card.append(code);
    const out = outputPreview(nb.widget(id) as CodeCell | undefined);
    if (out) card.append(h('div', `jp-reactive-card-output${s.error ? ' jp-reactive-card-error' : ''}`, out));

    const rows: (string | Node)[][] = [];
    const into = (g.up.get(id) ?? []).filter(e => e.kind === 'name');
    if (into.length)
      rows.push([
        'uses ',
        ...into.flatMap((e, i) => [i ? ', ' : '', this.nameLink(e.why.join(', ')), ' ← ', this.link(nb, e.from)])
      ]);
    const outOf = (g.down.get(id) ?? []).filter(e => e.kind === 'name');
    if (outOf.length) rows.push(this.refs(nb, 'used by ', [...new Set(outOf.map(e => e.to))], ''));
    const after = (g.up.get(id) ?? []).filter(e => e.kind === 'handle');
    const before = (g.down.get(id) ?? []).filter(e => e.kind === 'handle');
    for (const e of after) rows.push([`⚡ ${e.why.join(', ')} after `, this.link(nb, e.from)]);
    for (const e of before) rows.push([`⚡ ${e.why.join(', ')} before `, this.link(nb, e.to)]);
    if (!rows.length) rows.push([f?.global ? 'global: every later cell runs after it' : 'nothing goes in or out']);
    for (const r of rows) {
      const div = h('div', 'jp-reactive-card-row');
      div.append(...r);
      card.append(div);
    }

    const actions = h('div', 'jp-reactive-card-actions');
    const go = h('button', 'jp-reactive-card-go', 'Go to cell');
    go.type = 'button';
    go.onclick = () => this.host.go(nb, id);
    const run = h('button', 'jp-reactive-card-run', s.running ? 'Running…' : s.plus ? `Run (+${s.plus})` : 'Run');
    run.type = 'button';
    run.disabled = s.running;
    run.title = s.plus
      ? `Run this cell, what it needs first and ${s.plus} cell${s.plus > 1 ? 's' : ''} after`
      : 'Run this cell';
    run.onclick = () => void nb.run(id);
    actions.append(go, run);
    card.append(actions);
  }

  /** a name (or "a, b") that finds itself in the graph when tapped */
  private nameLink(names: string): HTMLElement {
    const b = h('button', 'jp-reactive-name-link', names);
    b.type = 'button';
    b.title = 'where it is defined and used';
    b.onclick = () => this.setQuery(names.split(', ')[0]);
    return b;
  }

  private svg(nb: ReactiveNotebook, order: string[], matches: { defs: Set<string>; uses: Set<string> }): SVGSVGElement {
    const g = nb.graph!;
    const page = this.kind === 'page' || (this.kind === 'around' && !this.focus);
    // By depth and around a cell, a row wraps at what fits the panel (at least two)
    const room = this.canvas.clientWidth / this.scale - PAD * 2 - 60;
    const fit = room > 0 ? Math.max(2, Math.floor((room + GAP_X) / (W + GAP_X))) : Infinity;
    // Notebook order leaves out a global cell's edges to every later cell (its node says global)
    const shown = page ? g.edges.filter(e => e.kind !== 'global') : g.edges;
    const plan =
      this.kind === 'depth'
        ? depthLayout(order, shown, fit)
        : this.kind === 'around' && this.focus
          ? aroundLayout(order, shown, this.focus, fit)
          : pageLayout(order, shown, headingsOf(nb));
    // Notebook order: rows close together (edges are arcs on the right, not between rows)
    const ROW = page ? H + 12 : H + GAP_Y;
    const places = plan.places;
    const pos = new Map(places.map(p => [p.id, { x: PAD + p.column * (W + GAP_X), y: PAD + p.layer * ROW }]));
    const lanes = Math.max(0, ...plan.lanes) + 1;
    const rows = Math.max(0, ...places.map(p => p.layer), ...plan.sections.map(x => x.layer)) + 1;
    const width =
      PAD * 2 +
      (Math.max(...places.map(p => p.column)) + 1) * (W + GAP_X) -
      GAP_X +
      (page ? 24 + lanes * LANE + 90 : 100);
    const height = PAD * 2 + rows * ROW - (ROW - H);
    const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
      const e = document.createElementNS(SVG, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
      return e;
    };
    const svg = el('svg', {
      width: Math.round(width * this.scale),
      height: Math.round(height * this.scale),
      viewBox: `0 0 ${width} ${height}`,
      class: `jp-reactive-graph${this.query ? ' jp-reactive-finding' : ''}`
    });
    const defs = el('defs', {});
    for (const kind of ['name', 'handle', 'global']) {
      const m = el('marker', {
        id: `jp-reactive-arrow-${kind}`,
        viewBox: '0 0 10 10',
        refX: 9,
        refY: 5,
        markerWidth: 7,
        markerHeight: 7,
        orient: 'auto-start-reverse'
      });
      m.appendChild(el('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: `jp-reactive-arrow-${kind}` }));
      defs.appendChild(m);
    }
    svg.appendChild(defs);

    for (const sec of plan.sections) {
      const y = PAD + sec.layer * ROW + H / 2 + 4;
      const t = el('text', { x: PAD, y, class: 'jp-reactive-section' });
      t.textContent = sec.title.length > 34 ? sec.title.slice(0, 33) + '…' : sec.title;
      svg.appendChild(t);
      svg.appendChild(el('line', { x1: PAD, x2: PAD + W, y1: y + 6, y2: y + 6, class: 'jp-reactive-section-rule' }));
    }
    const focus = this.focus;
    const up = focus ? upstream(g.up, focus) : new Set<string>();
    const down = focus ? downstream(g.down, focus) : new Set<string>();
    shown.forEach((e, index) => {
      const a = pos.get(e.from),
        b = pos.get(e.to);
      if (!a || !b) return;
      let d: string, lx: number, ly: number;
      if (page) {
        // an arc on the right, in its lane (short arcs nearest)
        const [x1, y1, x2, y2] = [a.x + W, a.y + H / 2, b.x + W, b.y + H / 2];
        const bulge = x1 + 16 + Math.max(0, plan.lanes[index]) * LANE;
        d = `M ${x1} ${y1} C ${bulge} ${y1}, ${bulge} ${y2}, ${x2} ${y2}`;
        [lx, ly] = [bulge - 2, (y1 + y2) / 2];
      } else if (b.y > a.y && b.y - a.y <= H + GAP_Y) {
        const [x1, y1, x2, y2] = [a.x + W / 2, a.y + H, b.x + W / 2, b.y];
        d = `M ${x1} ${y1} C ${x1} ${y1 + GAP_Y / 2}, ${x2} ${y2 - GAP_Y / 2}, ${x2} ${y2}`;
        [lx, ly] = [(x1 + x2) / 2, (y1 + y2) / 2];
      } else {
        // skipping rows, or to a cell above or beside: around the right side
        const [x1, y1, x2, y2] = [a.x + W, a.y + H / 2, b.x + W, b.y + H / 2];
        const bulge = Math.max(x1, x2) + GAP_X + 10 * Math.min(4, Math.abs(y2 - y1) / (H + GAP_Y));
        d = `M ${x1} ${y1} C ${bulge} ${y1}, ${bulge} ${y2}, ${x2} ${y2}`;
        [lx, ly] = [bulge, (y1 + y2) / 2];
      }
      const kind = e.kind === 'handle' || e.kind === 'global' ? e.kind : 'name';
      const lit = (e.from === focus || up.has(e.from)) && (e.to === focus || down.has(e.to) || up.has(e.to));
      const carries = this.query && kind !== 'global' && e.why.includes(this.query);
      svg.appendChild(
        el('path', {
          d,
          class: `jp-reactive-edge jp-reactive-edge-${kind}${lit ? ' jp-reactive-lit' : ''}${carries ? ' jp-reactive-carries' : ''}`,
          'marker-end': `url(#jp-reactive-arrow-${kind})`
        })
      );
      const label = el('text', { x: lx + 4, y: ly + 3, class: `jp-reactive-label jp-reactive-label-${kind}` });
      const text = (kind === 'handle' ? '⚡ ' : '') + (kind === 'global' ? 'global' : e.why.join(', '));
      label.textContent = text.length > 22 ? text.slice(0, 21) + '…' : text;
      if (kind !== 'global' && e.why.length) {
        // a wide invisible stroke makes the edge easy to tap: it finds the names it carries
        const hit = el('path', { d, class: 'jp-reactive-edge-hit' });
        const tip = el('title', {});
        tip.textContent = `${e.why.join(', ')}: ${ref(nb, e.from)} → ${ref(nb, e.to)}`;
        hit.appendChild(tip);
        const pick = () => this.setQuery(e.why[0]);
        hit.addEventListener('click', pick);
        label.addEventListener('click', pick);
        label.classList.add('jp-reactive-label-tap');
        svg.appendChild(hit);
      }
      // Notebook order: names only on the lit and found edges (the arcs would crowd them)
      if (!page || lit || carries) svg.appendChild(label);
    });
    for (const id of order) {
      const p = pos.get(id);
      if (!p) continue;
      const s = this.state(nb, id);
      const role =
        id === focus ? ' jp-reactive-active' : up.has(id) ? ' jp-reactive-up' : down.has(id) ? ' jp-reactive-down' : '';
      const flags = [
        s.stale ? 'jp-reactive-node-stale' : '',
        s.blocked || s.problems.length ? 'jp-reactive-node-blocked' : '',
        s.neverRun ? 'jp-reactive-node-fresh' : '',
        s.error ? 'jp-reactive-node-error' : '',
        s.running ? 'jp-reactive-node-running' : '',
        matches.defs.has(id) ? 'jp-reactive-node-defines' : '',
        matches.uses.has(id) ? 'jp-reactive-node-uses' : ''
      ]
        .filter(Boolean)
        .map(c => ' ' + c)
        .join('');
      const node = el('g', {
        class: `jp-reactive-node${role}${flags}`,
        transform: `translate(${p.x} ${p.y})`,
        'data-cell': id,
        role: 'button',
        tabindex: 0
      });
      node.appendChild(el('rect', { width: W, height: H, rx: 5 }));
      const f = nb.factsOf(id);
      const title = el('text', { x: 8, y: 14, class: 'jp-reactive-node-title' });
      title.textContent = `${ref(nb, id)}${s.effect ? ' ⚡' : ''}${s.problems.length ? ' ⛔' : ''}`;
      const status = el('text', { x: W - 8, y: 14, class: 'jp-reactive-node-status', 'text-anchor': 'end' });
      const word = s.running ? 'running' : s.error ? 'error' : s.stale ? 'stale' : s.neverRun ? 'not run' : '';
      status.textContent = [word, s.plus ? `+${s.plus}` : ''].filter(Boolean).join(' ');
      const names = el('text', { x: 8, y: 28, class: 'jp-reactive-node-names' });
      const shown = f?.error ? 'not analysed' : f?.defines.join(', ') || (f?.global ? 'global' : 'expression');
      names.textContent = shown.length > 19 ? shown.slice(0, 18) + '…' : shown;
      const tip = el('title', {});
      tip.textContent = f
        ? `defines: ${f.defines.join(', ') || '-'}\nuses: ${f.uses.join(', ') || '-'}` +
          (f.handles?.length ? `\nhandles: ${f.handles.join(', ')}` : '')
        : '';
      node.append(tip, title, status, names);
      const pick = () => {
        if (this._full) {
          this.focus = id;
          this.update();
        } else {
          this.focus = id;
          this.host.go(nb, id); // beside the notebook: select the cell too
        }
      };
      node.addEventListener('click', pick);
      node.addEventListener('keydown', ev => {
        if ((ev as KeyboardEvent).key === 'Enter') pick();
      });
      svg.appendChild(node);
    }
    return svg;
  }
}

/** The first line of a cell's output (an error's name and message), for the card. */
function outputPreview(cell: CodeCell | undefined): string {
  const outputs = cell?.model.outputs;
  if (!outputs) return '';
  for (let i = 0; i < outputs.length; i++) {
    const o = outputs.get(i);
    const json = o.toJSON() as { ename?: string; evalue?: string; text?: string | string[] };
    let text = '';
    if (o.type === 'error') text = `${json.ename}: ${json.evalue}`;
    else if (o.type === 'stream') text = Array.isArray(json.text) ? json.text.join('') : (json.text ?? '');
    else {
      const plain = o.data['text/plain'];
      text = Array.isArray(plain) ? plain.join('') : typeof plain === 'string' ? plain : `[${Object.keys(o.data)[0]}]`;
    }
    text = text.trim().split('\n')[0];
    if (text) return text.length > 120 ? text.slice(0, 119) + '…' : text;
  }
  return '';
}

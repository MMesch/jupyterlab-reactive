// The cell graph: the current notebook's cells top-down, in the side panel on a wide screen and full
// screen on a phone. Tap a cell to see what it needs and what needs it, with its code, its output, the
// names going in and out, and buttons to go to it or run it; find a name to see where it's defined and
// used. Drawing after jupyterlite-purescript-kernel's dependency panel (BSD-3, same author).
import type { CodeCell } from '@jupyterlab/cells';
import { Widget } from '@lumino/widgets';
import type { ReactiveNotebook } from '../notebook.js';
import { LAYOUTS, LayoutKind } from './layout.js';
import { CellState, drawGraph } from './draw.js';
import { ref } from './cells.js';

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

/** What the panel asks of the app: leaving it, and going to a cell. */
export interface IGraphHost {
  /** back to the notebook (full screen only) */
  back(nb: ReactiveNotebook): void;
  /** select a cell and show it in the notebook */
  go(nb: ReactiveNotebook, id: string): void;
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export type { CellState };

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
  private staleNow = new Set<string>();
  private _full = false;

  private bar = h('div', 'jp-reactive-bar');
  private backButton = h('button', 'jp-reactive-back');
  private find = h('input', 'jp-reactive-find');
  private found = h('div', 'jp-reactive-found');
  /** what the drawing shows: boxes and arrows, and how this layout places them */
  private legend = h('div', 'jp-reactive-legend');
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
    this.node.append(this.bar, this.legend, this.found, this.canvas, this.card);
    this.watchPinch();
  }

  /**
   * Pinch to zoom the graph (two fingers on it), between 0.5 and 2: the drawing is resized as the
   * fingers move, keeping the point between them in place, and redrawn when they lift.
   */
  private watchPinch(): void {
    const touches = new Map<number, { x: number; y: number }>();
    let start: { dist: number; scale: number; mid: { x: number; y: number }; scroll: { x: number; y: number } } | null =
      null;
    const dist = () => {
      const [a, b] = [...touches.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const mid = () => {
      const [a, b] = [...touches.values()];
      const r = this.canvas.getBoundingClientRect();
      return { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
    };
    this.canvas.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        start = {
          dist: dist(),
          scale: this.scale,
          mid: mid(),
          scroll: { x: this.canvas.scrollLeft, y: this.canvas.scrollTop }
        };
      }
    });
    this.canvas.addEventListener('pointermove', e => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!start || touches.size !== 2 || start.dist < 10) return;
      e.preventDefault();
      const scale = Math.min(2, Math.max(0.5, (start.scale * dist()) / start.dist));
      const svg = this.canvas.querySelector('svg');
      if (!svg) return;
      const box = svg.viewBox.baseVal;
      svg.setAttribute('width', String(Math.round(box.width * scale)));
      svg.setAttribute('height', String(Math.round(box.height * scale)));
      // the point that was under the fingers stays under them
      const m = mid();
      this.canvas.scrollLeft = (start.scroll.x + start.mid.x) * (scale / start.scale) - m.x;
      this.canvas.scrollTop = (start.scroll.y + start.mid.y) * (scale / start.scale) - m.y;
      this.pinched = scale;
    });
    const end = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (start && touches.size < 2) {
        start = null;
        if (this.pinched !== null) {
          const [x, y] = [this.canvas.scrollLeft, this.canvas.scrollTop];
          this.scale = Math.round(this.pinched * 100) / 100;
          this.pinched = null;
          this.update();
          requestAnimationFrame(() => {
            this.canvas.scrollLeft = x;
            this.canvas.scrollTop = y;
          });
        }
      }
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  private pinched: number | null = null;

  /** The zoom (1: actual size). */
  get zoom(): number {
    return this.scale;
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
    // not on screen: nothing to draw (onAfterShow draws when it comes back)
    if (!this.isVisible) return;
    const nb = this.nb;
    this.canvas.textContent = '';
    this.found.textContent = '';
    const how = LAYOUTS.find(l => l.kind === this.kind)?.caption ?? '';
    this.legend.textContent = `One box per code cell; an arrow: it uses a name defined there. ${how}.`;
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

    // once per drawing: every node's state and the card read it
    this.staleNow = nb.stale();
    const matches = this.findName(nb);
    this.canvas.appendChild(
      drawGraph({
        nb,
        order,
        kind: this.kind,
        focus: this.focus,
        query: this.query,
        matches,
        width: this.canvas.clientWidth,
        scale: this.scale,
        state: id => this.state(nb, id),
        onCell: id => {
          this.focus = id;
          if (this._full) this.update();
          else this.host.go(nb, id); // beside the notebook: select the cell too
        },
        onName: name => this.setQuery(name),
        onProblem: id => this.focusOn(id)
      })
    );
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
      stale: this.staleNow.has(id),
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

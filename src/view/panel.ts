// The side panel: the current notebook's cell graph, top-down; a click selects the cell. Drawing after
// jupyterlite-purescript-kernel's dependency panel (BSD-3, same author).
import { Widget } from '@lumino/widgets';
import { downstream, upstream } from '../graph/index.js';
import type { ReactiveNotebook } from '../notebook.js';
import { layout } from './layout.js';
import { ref, select } from './cells.js';

const SVG = 'http://www.w3.org/2000/svg';
const W = 132,
  H = 34,
  GAP_X = 20,
  GAP_Y = 46,
  PAD = 16;

export class GraphPanel extends Widget {
  private nb: ReactiveNotebook | null = null;

  constructor() {
    super();
    this.id = 'jp-reactive-panel';
    this.addClass('jp-reactive-panel');
    this.title.label = 'Cell graph';
    this.title.caption = 'How the cells of this notebook depend on each other';
    this.title.closable = true;
  }

  showNotebook(nb: ReactiveNotebook | null): void {
    this.nb = nb;
    this.update();
  }

  protected onAfterShow(): void {
    this.update();
  }

  protected onUpdateRequest(): void {
    this.node.textContent = '';
    const nb = this.nb;
    const note = (text: string) => {
      const p = document.createElement('p');
      p.textContent = text;
      this.node.appendChild(p);
    };
    if (!nb) return note('Open a notebook to see how its cells depend on each other.');
    if (nb.status === 'none')
      return note(
        "This notebook's kernel does not report what its cells define and use. For Python, load the analyser: %load_ext jupyterlab_reactive"
      );
    if (nb.status === 'unsupported')
      return note(`This kernel speaks protocol ${nb.unsupported?.join(', ')}: update jupyterlab-reactive.`);
    if (!nb.graph) return note('Waiting for the kernel…');
    const order = nb.order;
    if (!order.length) return note('No code cells yet.');
    this.node.appendChild(this.svg(nb, order));
  }

  private svg(nb: ReactiveNotebook, order: string[]): SVGSVGElement {
    const g = nb.graph!;
    const places = layout(order, g.edges);
    const pos = new Map(places.map(p => [p.id, { x: PAD + p.column * (W + GAP_X), y: PAD + p.layer * (H + GAP_Y) }]));
    const width = PAD * 2 + (Math.max(...places.map(p => p.column)) + 1) * (W + GAP_X) - GAP_X + 100;
    const height = PAD * 2 + (Math.max(...places.map(p => p.layer)) + 1) * (H + GAP_Y) - GAP_Y;
    const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
      const e = document.createElementNS(SVG, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
      return e;
    };
    const svg = el('svg', { width, height, viewBox: `0 0 ${width} ${height}`, class: 'jp-reactive-graph' });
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

    const active = nb.panel.content.activeCell?.model.id;
    const up = active ? upstream(g.up, active) : new Set<string>();
    const down = active ? downstream(g.down, active) : new Set<string>();
    const stale = nb.stale();
    for (const e of g.edges) {
      const a = pos.get(e.from),
        b = pos.get(e.to);
      if (!a || !b) continue;
      let d: string, lx: number, ly: number;
      if (b.y > a.y && b.y - a.y <= H + GAP_Y) {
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
      const lit = (e.from === active || up.has(e.from)) && (e.to === active || down.has(e.to) || up.has(e.to));
      svg.appendChild(
        el('path', {
          d,
          class: `jp-reactive-edge jp-reactive-edge-${kind}${lit ? ' jp-reactive-lit' : ''}`,
          'marker-end': `url(#jp-reactive-arrow-${kind})`
        })
      );
      const label = el('text', { x: lx + 4, y: ly + 3, class: `jp-reactive-label jp-reactive-label-${kind}` });
      const text = (kind === 'handle' ? '⚡ ' : '') + (kind === 'global' ? 'global' : e.why.join(', '));
      label.textContent = text.length > 22 ? text.slice(0, 21) + '…' : text;
      svg.appendChild(label);
    }
    const facts = (id: string) => nb.factsOf(id);
    for (const id of order) {
      const p = pos.get(id)!;
      const role =
        id === active
          ? ' jp-reactive-active'
          : up.has(id)
            ? ' jp-reactive-up'
            : down.has(id)
              ? ' jp-reactive-down'
              : '';
      const flags = `${stale.has(id) ? ' jp-reactive-node-stale' : ''}${g.blocked.has(id) ? ' jp-reactive-node-blocked' : ''}`;
      const node = el('g', { class: `jp-reactive-node${role}${flags}`, transform: `translate(${p.x} ${p.y})` });
      node.appendChild(el('rect', { width: W, height: H, rx: 5 }));
      const f = facts(id);
      const title = el('text', { x: 8, y: 14, class: 'jp-reactive-node-title' });
      const n = nb.previews.get(id) ?? 0;
      title.textContent = `${ref(nb, id)}${g.nodes.get(id)?.effectful && nb.hello?.effects ? ' ⚡' : ''}${stale.has(id) ? ' stale' : ''}${n ? ` +${n}` : ''}`;
      const names = el('text', { x: 8, y: 28, class: 'jp-reactive-node-names' });
      const shown = f?.error ? 'not analysed' : f?.defines.join(', ') || (f?.global ? 'global' : 'expression');
      names.textContent = shown.length > 19 ? shown.slice(0, 18) + '…' : shown;
      const tip = el('title', {});
      tip.textContent = f
        ? `defines: ${f.defines.join(', ') || '-'}\nuses: ${f.uses.join(', ') || '-'}` +
          (f.handles?.length ? `\nhandles: ${f.handles.join(', ')}` : '')
        : '';
      node.append(tip, title, names);
      node.addEventListener('click', () => select(nb, id));
      svg.appendChild(node);
    }
    return svg;
  }
}

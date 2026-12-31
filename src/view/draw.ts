// Drawing the cell graph as SVG (no state of its own): the layout chosen in the panel, headings,
// conflicts and cycles, edges with their names, and the cells with their states. The panel (panel.ts)
// keeps the frame, the card and what is focused or searched. Drawing and colours after
// jupyterlite-purescript-kernel's dependency view (BSD-3, same author).
import { downstream, upstream } from '../graph/index.js';
import type { ReactiveNotebook } from '../notebook.js';
import { LayoutKind, aroundLayout, degreeLayout, depthLayout, forceLayout, pageLayout } from './layout.js';
import { ref } from './cells.js';

const SVG = 'http://www.w3.org/2000/svg';
/** room per lane of arcs (notebook order) */
const LANE = 9;
/** For each code cell, the nearest markdown heading above it (its last heading line). */
export function headingsOf(nb: ReactiveNotebook): (id: string) => string | undefined {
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

export interface DrawInput {
  nb: ReactiveNotebook;
  order: string[];
  kind: LayoutKind;
  /** the cell the graph is about (lit with what it needs and what needs it) */
  focus: string | null;
  /** the name searched for ('' for none) */
  query: string;
  matches: { defs: Set<string>; uses: Set<string> };
  /** the room the drawing has, in screen pixels, and the zoom */
  width: number;
  scale: number;
  state(id: string): CellState;
  /** a cell, a name on an edge, a conflict were tapped */
  onCell(id: string): void;
  onName(name: string): void;
  onProblem(id: string): void;
}

/** The graph as an SVG element. */
export function drawGraph(input: DrawInput): SVGSVGElement {
  const { nb, order, matches } = input;
  const g = nb.graph!;
  // one cell per row with arcs on the right: notebook order, and the orders by degree
  const page =
    input.kind === 'page' || input.kind === 'out' || input.kind === 'in' || (input.kind === 'around' && !input.focus);
  // By depth and around a cell, a row wraps at what fits the panel (at least two)
  const room = input.width / input.scale - PAD * 2 - 60;
  const fit = room > 0 ? Math.max(2, Math.floor((room + GAP_X) / (W + GAP_X))) : Infinity;
  // Notebook order and closeness leave out a global cell's edges to every later cell (its node says
  // global): they'd crowd the arcs, and pull every cell towards it
  const shown = page || input.kind === 'close' ? g.edges.filter(e => e.kind !== 'global') : g.edges;
  const close = input.kind === 'close';
  const plan = close
    ? forceLayout(order, shown, W, H, room > 0 ? room + 60 : 360)
    : input.kind === 'depth'
      ? depthLayout(order, shown, fit)
      : input.kind === 'around' && input.focus
        ? aroundLayout(order, shown, input.focus, fit)
        : input.kind === 'out' || input.kind === 'in'
          ? degreeLayout(order, shown, input.kind)
          : pageLayout(order, shown, headingsOf(nb));
  // Problems: the cells of each cycle (their edges are drawn red) and the conflicts (a red dashed
  // link between the two cells defining the same name; there is no edge between them)
  const cycleOf = new Map<string, string>();
  for (const p of g.problems) if (p.kind === 'cycle') cycleOf.set(p.cell, [p.cell, ...(p.with ?? [])].sort().join(' '));
  const conflicts = g.problems.filter(p => p.kind === 'conflict' && p.with?.length);
  // Notebook order: rows close together (edges are arcs on the right, not between rows)
  const ROW = page ? H + 12 : H + GAP_Y;
  const places = plan.places;
  // one cell per row: conflict links go on the left, which needs room
  const conflictLabel = (p: { names?: string[] }) => {
    const t = (p.names ?? []).join(', ');
    return t.length > 12 ? t.slice(0, 11) + '…' : t;
  };
  const LEFT = page && conflicts.length ? 28 + 7 * Math.max(...conflicts.map(p => conflictLabel(p).length)) : 0;
  // a box's top left: from its row and column, or (closeness) from its centre
  const pos = new Map(
    places.map(p => {
      const c = plan.at?.get(p.id);
      return [
        p.id,
        c
          ? { x: PAD + c.x - W / 2, y: PAD + c.y - H / 2 }
          : { x: PAD + LEFT + p.column * (W + GAP_X), y: PAD + p.layer * ROW }
      ];
    })
  );
  const lanes = Math.max(0, ...plan.lanes) + 1;
  const rows = Math.max(0, ...places.map(p => p.layer), ...plan.sections.map(x => x.layer)) + 1;
  const boxes = [...pos.values()];
  const width = close
    ? PAD * 2 + Math.max(...boxes.map(b => b.x + W)) - PAD
    : PAD * 2 +
      LEFT +
      (Math.max(...places.map(p => p.column)) + 1) * (W + GAP_X) -
      GAP_X +
      (page ? 24 + lanes * LANE + 90 : 100);
  const height = close ? PAD * 2 + Math.max(...boxes.map(b => b.y + H)) - PAD : PAD * 2 + rows * ROW - (ROW - H);
  const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
    const e = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    return e;
  };
  const svg = el('svg', {
    width: Math.round(width * input.scale),
    height: Math.round(height * input.scale),
    viewBox: `0 0 ${width} ${height}`,
    class: `jp-reactive-graph${input.query ? ' jp-reactive-finding' : ''}`
  });
  const defs = el('defs', {});
  for (const kind of ['name', 'handle', 'global', 'problem']) {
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
    const t = el('text', { x: PAD + LEFT, y, class: 'jp-reactive-section' });
    t.textContent = sec.title.length > 34 ? sec.title.slice(0, 33) + '…' : sec.title;
    svg.appendChild(t);
    svg.appendChild(
      el('line', { x1: PAD + LEFT, x2: PAD + LEFT + W, y1: y + 6, y2: y + 6, class: 'jp-reactive-section-rule' })
    );
  }
  for (const p of conflicts) {
    const a = pos.get(p.cell),
      b = pos.get(p.with![0]);
    if (!a || !b) continue;
    let d: string, lx: number, ly: number;
    if (page) {
      const [x, y1, y2] = [a.x, a.y + H / 2, b.y + H / 2];
      const bulge = x - 20;
      d = `M ${x} ${y1} C ${bulge} ${y1}, ${bulge} ${y2}, ${x} ${y2}`;
      [lx, ly] = [bulge - 2, (y1 + y2) / 2];
    } else {
      const [x1, y1, x2, y2] = [a.x + W / 2, a.y + H / 2, b.x + W / 2, b.y + H / 2];
      d = `M ${x1} ${y1} L ${x2} ${y2}`;
      [lx, ly] = [(x1 + x2) / 2 + 4, (y1 + y2) / 2];
    }
    const link = el('path', { d, class: 'jp-reactive-conflict', 'data-cells': `${p.cell} ${p.with![0]}` });
    const hit = el('path', { d, class: 'jp-reactive-edge-hit' });
    const tip = el('title', {});
    tip.textContent = `${ref(nb, p.cell)}: ${p.message}`;
    hit.appendChild(tip);
    hit.addEventListener('click', () => input.onProblem(p.cell));
    const label = el('text', {
      x: lx,
      y: ly + 3,
      class: 'jp-reactive-label jp-reactive-label-problem',
      'text-anchor': page ? 'end' : 'start'
    });
    label.textContent = conflictLabel(p);
    label.addEventListener('click', () => input.onProblem(p.cell));
    svg.append(link, hit, label);
  }
  const focus = input.focus;
  const up = focus ? upstream(g.up, focus) : new Set<string>();
  const down = focus ? downstream(g.down, focus) : new Set<string>();
  shown.forEach((e, index) => {
    const a = pos.get(e.from),
      b = pos.get(e.to);
    if (!a || !b) return;
    let d: string, lx: number, ly: number;
    if (close) {
      // straight, from box edge to box edge
      const [cx1, cy1, cx2, cy2] = [a.x + W / 2, a.y + H / 2, b.x + W / 2, b.y + H / 2];
      const clip = (dx: number, dy: number) => {
        const t = Math.min(dx ? W / 2 / Math.abs(dx) : Infinity, dy ? H / 2 / Math.abs(dy) : Infinity);
        return Math.min(1, t);
      };
      const [ddx, ddy] = [cx2 - cx1, cy2 - cy1];
      const t1 = clip(ddx, ddy);
      const [x1, y1, x2, y2] = [cx1 + ddx * t1, cy1 + ddy * t1, cx2 - ddx * t1, cy2 - ddy * t1];
      d = `M ${x1} ${y1} L ${x2} ${y2}`;
      [lx, ly] = [(x1 + x2) / 2, (y1 + y2) / 2];
    } else if (page) {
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
    const inCycle = !!cycleOf.get(e.from) && cycleOf.get(e.from) === cycleOf.get(e.to);
    const carries = input.query && kind !== 'global' && e.why.includes(input.query);
    svg.appendChild(
      el('path', {
        d,
        class: `jp-reactive-edge jp-reactive-edge-${kind}${lit ? ' jp-reactive-lit' : ''}${carries ? ' jp-reactive-carries' : ''}${inCycle ? ' jp-reactive-cycle' : ''}`,
        'marker-end': `url(#jp-reactive-arrow-${inCycle ? 'problem' : kind})`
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
      const pick = () => input.onName(e.why[0]);
      hit.addEventListener('click', pick);
      label.addEventListener('click', pick);
      label.classList.add('jp-reactive-label-tap');
      svg.appendChild(hit);
    }
    if (inCycle) label.classList.add('jp-reactive-label-problem');
    // names only where they're asked about (the cell in focus, a name searched, a cycle): everywhere
    // else they'd crowd and overlap; tapping an edge shows its names
    if (lit || carries || inCycle) svg.appendChild(label);
  });
  for (const id of order) {
    const p = pos.get(id);
    if (!p) continue;
    const s = input.state(id);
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
    const deg = plan.degree?.get(id);
    title.textContent =
      `${ref(nb, id)}${s.effect ? ' ⚡' : ''}${s.problems.length ? ' ⛔' : ''}` +
      (deg !== undefined ? ` · ${deg}` : '');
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
    const pick = () => input.onCell(id);
    node.addEventListener('click', pick);
    node.addEventListener('keydown', ev => {
      if ((ev as KeyboardEvent).key === 'Enter') pick();
    });
    svg.appendChild(node);
  }
  return svg;
}

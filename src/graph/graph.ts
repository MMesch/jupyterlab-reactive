// The cell graph: built from the facts a kernel reports about each cell (PROTOCOL.md, "facts"), or
// taken as the kernel sends it ("graph"). Pure: no JupyterLab here, so it is tested in Node.

/** What a use of a name refers to when several cells define it (PROTOCOL.md, "Naming rules"). */
export type NamingRule = 'unique' | 'page' | 'last';

/** What a kernel reports about one cell. */
export interface CellFacts {
  id: string;
  defines: string[];
  uses: string[];
  /** running it may do more than compute values; when a kernel does not say, true */
  effectful?: boolean;
  /** names it defines whose values are shared mutable things */
  handles?: string[];
  /** it changes something every later cell may depend on without naming it (imports, instances) */
  global?: boolean;
  /** it could not be analysed: no facts */
  error?: string | null;
}

export type EdgeKind = 'name' | 'handle' | 'global' | (string & {});

/** to depends on from, because of the names (or handles) in why */
export interface Edge {
  from: string;
  to: string;
  kind: EdgeKind;
  why: string[];
}

export interface Problem {
  cell: string;
  kind: 'conflict' | 'cycle' | 'error' | 'kernel';
  message: string;
  /** the other cells: the one that defines the name already (conflict), the cells of the cycle */
  with?: string[];
  /** the names involved (conflict) */
  names?: string[];
}

export interface Node {
  id: string;
  effectful: boolean;
}

export interface Graph {
  /** the cells in page order */
  order: string[];
  nodes: Map<string, Node>;
  edges: Edge[];
  /** edges into each cell, and out of it */
  up: Map<string, Edge[]>;
  down: Map<string, Edge[]>;
  problems: Problem[];
  /** cells that may not run: in a cycle, or defining a name another cell defines (unique) */
  blocked: Set<string>;
  /** a topological order of the cells that are not blocked, ties broken by page order */
  rank: Map<string, number>;
}

/** The graph of a notebook's cells (in page order) from their facts, by the kernel's naming rule. */
export function fromFacts(cells: CellFacts[], rule: NamingRule): Graph {
  const pos = new Map(cells.map((c, i) => [c.id, i]));
  const problems: Problem[] = [];
  const blocked = new Set<string>();
  const edges = new EdgeSet();

  for (const c of cells) if (c.error) problems.push({ cell: c.id, kind: 'error', message: c.error });
  const ok = cells.filter(c => !c.error);

  // names: who defines what each cell uses
  if (rule === 'unique') {
    const definer = new Map<string, string>();
    for (const c of ok)
      for (const n of c.defines) {
        const d = definer.get(n);
        if (d === undefined) definer.set(n, c.id);
        else if (d !== c.id) {
          problems.push({
            cell: c.id,
            kind: 'conflict',
            message: `${n} is defined in #${label(cells, d)} already`,
            with: [d],
            names: [n]
          });
          blocked.add(c.id);
        }
      }
    for (const c of ok)
      for (const n of c.uses) {
        const d = definer.get(n);
        if (d !== undefined && d !== c.id) edges.add(d, c.id, 'name', n);
      }
  } else {
    // page and last: the nearest definition above (last plans in page order too; order.ts warns)
    const latest = new Map<string, string>();
    for (const c of ok) {
      for (const n of c.uses) {
        const d = latest.get(n);
        if (d !== undefined) edges.add(d, c.id, 'name', n);
      }
      for (const n of c.defines) latest.set(n, c.id);
    }
  }

  // handles: the handles each cell touches, directly or through the pure definitions it uses
  const handleNames = new Set(ok.flatMap(c => c.handles ?? []));
  if (handleNames.size) {
    const byId = new Map(ok.map(c => [c.id, c]));
    const touched = new Map(
      ok.map(c => [c.id, new Set([...c.defines, ...c.uses].filter(n => handleNames.has(n)))] as const)
    );
    const nameEdges = edges.list().filter(e => e.kind === 'name');
    for (let changed = true; changed;) {
      changed = false;
      for (const e of nameEdges) {
        if (effectful(byId.get(e.from)!)) continue;
        const into = touched.get(e.to)!;
        for (const h of touched.get(e.from)!)
          if (!into.has(h)) {
            into.add(h);
            changed = true;
          }
      }
    }
    // effectful cells that touch a handle depend on the one before them that touched it
    const lastTouch = new Map<string, string>();
    for (const c of ok) {
      if (!effectful(c)) continue;
      for (const h of [...touched.get(c.id)!].sort()) {
        const before = lastTouch.get(h);
        if (before !== undefined) edges.add(before, c.id, 'handle', h);
        lastTouch.set(h, c.id);
      }
    }
  }

  // global cells: every later cell that is not upstream of them depends on them
  const globals = ok.filter(c => c.global);
  if (globals.length) {
    const draft = index(edges.list());
    for (const g of globals) {
      const above = upstream(draft.up, g.id);
      for (const c of ok) if (pos.get(c.id)! > pos.get(g.id)! && !above.has(c.id)) edges.add(g.id, c.id, 'global', '');
    }
  }

  const nodes = new Map(cells.map(c => [c.id, { id: c.id, effectful: effectful(c) }]));
  return finish(
    cells.map(c => c.id),
    nodes,
    edges.list(),
    problems,
    blocked
  );
}

/** The graph a kernel sends ("graph"): taken as given; cycles are found here if the kernel did not. */
export function fromKernel(
  order: string[],
  nodes: { id: string; effectful?: boolean; error?: string | null }[],
  edges: Edge[],
  problems: { cell: string; message: string }[] = []
): Graph {
  const known = new Set(order);
  const ps: Problem[] = [];
  for (const n of nodes) if (n.error) ps.push({ cell: n.id, kind: 'error', message: n.error });
  for (const p of problems) ps.push({ cell: p.cell, kind: 'kernel', message: p.message });
  const set = new EdgeSet();
  for (const e of edges)
    if (known.has(e.from) && known.has(e.to) && e.from !== e.to)
      for (const w of e.why.length ? e.why : ['']) set.add(e.from, e.to, e.kind, w);
  const byId = new Map(nodes.map(n => [n.id, n]));
  const ns = new Map(order.map(id => [id, { id, effectful: byId.get(id)?.effectful ?? true }]));
  return finish(order, ns, set.list(), ps, new Set(problems.map(p => p.cell)));
}

/** Everything upstream of a cell (not the cell itself), over any edges. */
export function upstream(up: Map<string, Edge[]>, id: string): Set<string> {
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length)
    for (const e of up.get(stack.pop()!) ?? [])
      if (!seen.has(e.from) && e.from !== id) {
        seen.add(e.from);
        stack.push(e.from);
      }
  return seen;
}

/** Everything downstream of a cell (not the cell itself). */
export function downstream(down: Map<string, Edge[]>, id: string): Set<string> {
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length)
    for (const e of down.get(stack.pop()!) ?? [])
      if (!seen.has(e.to) && e.to !== id) {
        seen.add(e.to);
        stack.push(e.to);
      }
  return seen;
}

// ------------------------------------------------------------------ helpers

const effectful = (c: CellFacts) => c.effectful ?? true;
const label = (cells: CellFacts[], id: string) => String(cells.findIndex(c => c.id === id) + 1);

/** Edges keyed by (from, to, kind), their reasons merged. */
class EdgeSet {
  private map = new Map<string, Edge>();
  add(from: string, to: string, kind: EdgeKind, why: string): void {
    if (from === to) return;
    const k = `${from}\u0000${to}\u0000${kind}`;
    let e = this.map.get(k);
    if (!e) this.map.set(k, (e = { from, to, kind, why: [] }));
    if (why && !e.why.includes(why)) e.why.push(why);
  }
  list(): Edge[] {
    return [...this.map.values()];
  }
}

function index(edges: Edge[]): { up: Map<string, Edge[]>; down: Map<string, Edge[]> } {
  const up = new Map<string, Edge[]>(),
    down = new Map<string, Edge[]>();
  for (const e of edges) {
    if (!up.has(e.to)) up.set(e.to, []);
    up.get(e.to)!.push(e);
    if (!down.has(e.from)) down.set(e.from, []);
    down.get(e.from)!.push(e);
  }
  return { up, down };
}

function finish(
  order: string[],
  nodes: Map<string, Node>,
  edges: Edge[],
  problems: Problem[],
  blocked: Set<string>
): Graph {
  const { up, down } = index(edges);
  for (const cycle of cycles(order, down)) {
    const names = cycle.map(id => `#${order.indexOf(id) + 1}`).join(', ');
    for (const id of cycle) {
      problems.push({
        cell: id,
        kind: 'cycle',
        message: `the cells ${names} depend on each other`,
        with: cycle.filter(other => other !== id)
      });
      blocked.add(id);
    }
  }
  return { order, nodes, edges, up, down, problems, blocked, rank: rankOf(order, up, down, blocked) };
}

/** The strongly connected parts with more than one cell (Tarjan), in page order. */
function cycles(order: string[], down: Map<string, Edge[]>): string[][] {
  const at = new Map<string, number>(),
    low = new Map<string, number>(),
    on = new Set<string>(),
    stack: string[] = [],
    out: string[][] = [];
  let n = 0;
  const visit = (v: string): void => {
    at.set(v, n);
    low.set(v, n++);
    stack.push(v);
    on.add(v);
    for (const e of down.get(v) ?? []) {
      if (!at.has(e.to)) {
        visit(e.to);
        low.set(v, Math.min(low.get(v)!, low.get(e.to)!));
      } else if (on.has(e.to)) low.set(v, Math.min(low.get(v)!, at.get(e.to)!));
    }
    if (low.get(v) === at.get(v)) {
      const part: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        on.delete(w);
        part.push(w);
      } while (w !== v);
      if (part.length > 1) out.push(part.sort((a, b) => order.indexOf(a) - order.indexOf(b)));
    }
  };
  for (const v of order) if (!at.has(v)) visit(v);
  return out;
}

/** Kahn's algorithm over the cells that are not blocked (edges from blocked cells left out), always taking
 *  the earliest cell on the page. */
function rankOf(
  order: string[],
  up: Map<string, Edge[]>,
  down: Map<string, Edge[]>,
  blocked: Set<string>
): Map<string, number> {
  const pos = new Map(order.map((id, i) => [id, i]));
  const waiting = new Map<string, number>();
  for (const id of order)
    if (!blocked.has(id)) waiting.set(id, (up.get(id) ?? []).filter(e => !blocked.has(e.from)).length);
  const ready = order.filter(id => waiting.get(id) === 0);
  const rank = new Map<string, number>();
  while (ready.length) {
    ready.sort((a, b) => pos.get(a)! - pos.get(b)!);
    const v = ready.shift()!;
    rank.set(v, rank.size);
    for (const e of down.get(v) ?? []) {
      if (!waiting.has(e.to)) continue;
      const left = waiting.get(e.to)! - 1;
      waiting.set(e.to, left);
      if (left === 0) ready.push(e.to);
    }
  }
  return rank;
}

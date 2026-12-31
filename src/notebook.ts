// One notebook made reactive: its cells, the kernel's facts, the graph, the tracker, and runs.
//
// The user runs cells as always. When JupyterLab schedules a cell, the stale cells it needs are sent to
// the kernel first (the signal comes just before the cell's own request, so they reach the kernel's queue
// ahead of it); when it has run, its dependents run one after another. Cells the extension runs go
// through CodeCell.execute, as JupyterLab's own executor does; the executor is not replaced.
import type { NotebookPanel } from '@jupyterlab/notebook';
import { NotebookActions } from '@jupyterlab/notebook';
import { CodeCell, type Cell } from '@jupyterlab/cells';
import type { Kernel } from '@jupyterlab/services';
import { Signal, type ISignal } from '@lumino/signaling';
import {
  fromFacts,
  fromKernel,
  plan,
  previews,
  prerequisites,
  Tracker,
  outOfOrder,
  type CellFacts,
  type Graph,
  type NamingRule,
  type OutOfOrder,
  type Run,
  type Settings
} from './graph/index.js';
import { Link, type CellSource, type Hello, type KernelMsg } from './link.js';

const METADATA = 'reactive';
const DEFAULT: Settings = { mode: 'run', prerequisites: 'auto' };

export type Status = 'connecting' | 'on' | 'none' | 'unsupported';

export class ReactiveNotebook {
  private _changed = new Signal<this, void>(this);
  get changed(): ISignal<this, void> {
    return this._changed;
  }
  status: Status = 'connecting';
  hello: Hello | null = null;
  graph: Graph | null = null;
  tracker = new Tracker();
  previews = new Map<string, number>();
  outOfOrder: OutOfOrder[] = [];
  /** prerequisites listed (not run) for the last run, with prerequisites: offer */
  offered: string[] = [];
  unsupported: number[] | null = null;

  private link: Link | null = null;
  private facts = new Map<string, CellFacts>();
  private kernelGraph: Extract<KernelMsg, { type: 'graph' }> | null = null;
  private sources = new Map<string, string>();
  private reports = new Map<string, string[]>();
  private history: string[] = [];
  /** cells sent to the kernel and not finished: never sent twice */
  private inFlight = new Set<string>();
  private runs = new Map<string, Run>();
  private timer = 0;
  private disposed = false;
  private linkedKernel: unknown = null;
  /** restarting: the comm is to be opened again once the kernel is idle */
  private restarted = false;
  /** the kernel opened the comm itself since the last restart */
  private adoptedSinceRestart = false;

  constructor(readonly panel: NotebookPanel) {
    const ctx = panel.sessionContext;
    ctx.ready.then(() => this.connect());
    // the new kernel from the signal: session.kernel can still be the old one when it fires (#4)
    ctx.kernelChanged.connect((_, args) => this.connect(args.newValue));
    ctx.statusChanged.connect((_, s) => {
      if (s === 'restarting' || s === 'autorestarting') {
        this.restart();
        this.restarted = true;
      } else if (this.restarted && s === 'idle') {
        // A restart keeps the connection but the new kernel has no comm: open it again, unless the
        // kernel opened one itself meanwhile (PROTOCOL.md, Transport) (#4)
        this.restarted = false;
        if (!this.adoptedSinceRestart) this.connect(undefined, true);
      }
    });
    panel.content.model?.contentChanged.connect(() => this.schedule());
    NotebookActions.executionScheduled.connect(this.onScheduled, this);
    NotebookActions.executed.connect(this.onExecuted, this);
    panel.disposed.connect(() => this.dispose());
  }

  // ------------------------------------------------------------------ settings (in the notebook's metadata)

  get settings(): Settings {
    const m = this.panel.content.model?.getMetadata(METADATA) as Partial<Settings> | undefined;
    return { ...DEFAULT, ...(this.hello?.mode ? { mode: this.hello.mode } : {}), ...(m ?? {}) };
  }

  set settings(s: Settings) {
    this.panel.content.model?.setMetadata(METADATA, { mode: s.mode, prerequisites: s.prerequisites });
    this.update();
  }

  // ------------------------------------------------------------------ the kernel

  /** Link to a kernel (by default the session's); `force`: again, to the same kernel (after a restart). */
  private connect(given?: Kernel.IKernelConnection | null, force = false): void {
    const kernel = given !== undefined ? given : this.panel.sessionContext.session?.kernel;
    // `ready` and `kernelChanged` both fire for the first kernel: one comm per kernel, else the
    // kernel's answer to the first open (a close, without the analyser) finds the comm gone.
    if (!force && this.link && this.linkedKernel === kernel) return;
    this.link?.dispose();
    this.link = null;
    this.linkedKernel = kernel ?? null;
    if (!kernel || this.disposed) return;
    this.status = 'connecting';
    this.hello = null;
    this.facts.clear();
    this.kernelGraph = null;
    this.tracker = new Tracker();
    this.history = [];
    const cells = this.cellList();
    this.sources = new Map(cells.map(c => [c.id, c.source ?? '']));
    this.link = new Link(
      kernel as Kernel.IKernelConnection,
      cells,
      m => this.onKernel(m),
      () => {
        if (this.status === 'connecting') this.status = 'none';
        this.update();
      },
      () => {
        // the kernel opened the comm (a bolt-on loaded now, or after a restart): it has not seen our cells
        this.adoptedSinceRestart = true;
        const all = this.cellList();
        this.sources = new Map(all.map(c => [c.id, c.source ?? '']));
        this.link?.send({ type: 'cells', cells: all });
      }
    );
    this._changed.emit();
  }

  private restart(): void {
    this.adoptedSinceRestart = false;
    this.tracker.forget();
    this.history = [];
    this.inFlight.clear();
    this.runs.clear();
    this.update();
  }

  private onKernel(m: KernelMsg): void {
    switch (m.type) {
      case 'hello':
        this.hello = m;
        this.status = 'on';
        break;
      case 'facts':
        for (const f of m.cells) this.facts.set(f.id, f);
        break;
      case 'graph':
        this.kernelGraph = m;
        break;
      case 'report':
        this.reports.set(m.cell, m.changed);
        return; // used when the cell's run finishes
      case 'mode':
        this.settings = { ...this.settings, mode: m.mode };
        return;
      case 'forget':
        this.tracker.forget();
        break;
      case 'unsupported':
        this.status = 'unsupported';
        this.unsupported = m.versions;
        break;
      default:
        return;
    }
    this.update();
  }

  // ------------------------------------------------------------------ cells

  /** The notebook's cells for the kernel: code cells, and markdown only if the kernel asks for it. */
  private cellList(): CellSource[] {
    const out: CellSource[] = [];
    for (const c of this.panel.content.model?.cells ?? []) {
      if (c.type === 'code') out.push({ id: c.id, kind: 'code', source: c.sharedModel.getSource() });
    }
    return out;
  }

  /** The code cells in page order. */
  get order(): string[] {
    return this.cellList().map(c => c.id);
  }

  /** after an edit: tell the kernel (debounced), and mark edited cells */
  private schedule(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.sync(), 250);
  }

  private sync(): void {
    if (this.disposed) return;
    const cells = this.cellList();
    let changed = cells.length !== this.sources.size;
    const now = new Map(cells.map(c => [c.id, c.source ?? '']));
    for (const [id, src] of now) {
      const before = this.sources.get(id);
      if (before !== src) {
        changed = true;
        if (before !== undefined) this.tracker.edited(id);
      }
    }
    for (const id of this.sources.keys())
      if (!now.has(id)) {
        changed = true;
        this.tracker.remove(id);
        this.facts.delete(id);
      }
    this.sources = now;
    if (changed) {
      this.link?.send({ type: 'cells', cells });
      this.update();
    }
  }

  // ------------------------------------------------------------------ the graph

  private rebuild(): void {
    const order = this.order;
    if (this.hello?.supplies === 'graph' && this.kernelGraph) {
      const g = this.kernelGraph;
      this.graph = fromKernel(order, g.nodes, g.edges, g.problems);
    } else if (this.hello) {
      const facts = order.map(id => this.facts.get(id) ?? { id, defines: [], uses: [], effectful: true });
      const rule: NamingRule = this.hello.names ?? 'page';
      this.graph = fromFacts(facts, rule);
      this.outOfOrder = rule === 'last' ? outOfOrder(facts, this.history) : [];
    } else this.graph = null;
  }

  private update(): void {
    if (this.disposed) return;
    this.rebuild();
    this.previews =
      this.graph && this.settings.mode !== 'off' ? previews(this.graph, this.tracker, this.settings) : new Map();
    this._changed.emit();
  }

  /** Cells that ran and need to run again (never-run cells are not marked). */
  stale(): Set<string> {
    if (!this.graph) return new Set();
    return new Set([...this.tracker.stale(this.graph)].filter(id => this.tracker.hasRun(id)));
  }

  // ------------------------------------------------------------------ running

  private get active(): boolean {
    return this.status === 'on' && !!this.graph && this.settings.mode !== 'off';
  }

  private onScheduled(_: unknown, args: { notebook: unknown; cell: Cell }): void {
    if (args.notebook !== this.panel.content || args.cell.model.type !== 'code') return;
    this.sync(); // the cell may have been edited a moment ago
    const id = args.cell.model.id;
    this.inFlight.add(id);
    if (!this.active || !this.graph) return;
    const p = plan(this.graph, this.tracker, id, this.settings);
    if ('refused' in p) return; // the kernel refuses it too; the view shows why
    this.runs.set(id, p);
    this.offered = p.offered;
    // prerequisites: sent now, so they reach the kernel before this cell
    for (let c = p.next(); c !== undefined && c !== id; c = p.next()) {
      if (this.inFlight.has(c)) {
        p.skip(c);
        continue;
      }
      void this.execute(c, p);
      p.sent(c);
    }
    this._changed.emit();
  }

  private onExecuted(_: unknown, args: { notebook: unknown; cell: Cell; success: boolean }): void {
    if (args.notebook !== this.panel.content || args.cell.model.type !== 'code') return;
    const id = args.cell.model.id;
    this.finished(id, args.success);
    const p = this.runs.get(id);
    if (p) {
      this.runs.delete(id);
      if (args.success) p.ran(id);
      else p.failed(id);
      void this.drain(p);
    }
    this.update();
  }

  private finished(id: string, ok: boolean): void {
    this.inFlight.delete(id);
    if (ok && this.graph) {
      this.tracker.ran(this.graph, id, this.hello?.reports ? this.reports.get(id) : undefined);
      this.history.push(id);
    }
    this.reports.delete(id);
  }

  /** the dependents, one after another */
  private async drain(p: Run): Promise<void> {
    for (let c = p.next(); c !== undefined; c = p.next()) {
      if (this.inFlight.has(c)) {
        p.skip(c); // the user queued it already
        continue;
      }
      const ok = await this.execute(c, p);
      if (!ok) return;
    }
  }

  /** run one cell (not scheduled by the user): true if it ran without error */
  private async execute(id: string, p: Run): Promise<boolean> {
    const cell = this.widget(id);
    if (!(cell instanceof CodeCell)) {
      p.skip(id);
      return false;
    }
    this.inFlight.add(id);
    this._changed.emit();
    let ok = false;
    try {
      const reply = await this.runKeepingHeight(cell);
      ok = !reply || reply.content.status === 'ok';
    } catch {
      ok = false;
    }
    this.finished(id, ok);
    if (ok) p.ran(id);
    else p.failed(id);
    this.update();
    return ok;
  }

  /**
   * Run a cell without the page jumping: JupyterLab clears a cell's outputs
   * as its run starts, so the cell shrinks and everything below moves, then
   * grows back. The cell keeps its height until the run ends (issue #2).
   */
  private async runKeepingHeight(cell: CodeCell): ReturnType<typeof CodeCell.execute> {
    const node = cell.node;
    const held = cell.model.outputs.length > 0 && node.isConnected;
    if (held) node.style.minHeight = `${node.offsetHeight}px`;
    try {
      return await CodeCell.execute(cell, this.panel.sessionContext);
    } finally {
      if (held) requestAnimationFrame(() => (node.style.minHeight = ''));
    }
  }

  /**
   * Run a cell from outside the notebook (the graph's Run): what it needs
   * first and its dependents after, as a run from its ▶ would, one cell at a
   * time, without selecting or scrolling. Without a graph, just the cell.
   */
  async run(id: string): Promise<void> {
    const cell = this.widget(id);
    if (!(cell instanceof CodeCell) || this.inFlight.has(id)) return;
    this.sync();
    const p = this.active && this.graph ? plan(this.graph, this.tracker, id, this.settings) : null;
    if (!p || 'refused' in p) {
      this.inFlight.add(id);
      this._changed.emit();
      const reply = await this.runKeepingHeight(cell).catch(() => undefined);
      this.finished(id, !!reply && reply.content.status === 'ok');
      this.update();
      return;
    }
    await this.drain(p);
  }

  /** a cell is running or queued (by the user or a reactive run) */
  isRunning(id: string): boolean {
    return this.inFlight.has(id);
  }

  /** a cell ran since the kernel started */
  hasRun(id: string): boolean {
    return this.tracker.hasRun(id);
  }

  /** run the stale cells a cell needs (the button of prerequisites: offer) */
  async runPrerequisites(id: string): Promise<void> {
    if (!this.graph) return;
    for (const c of prerequisites(this.graph, this.tracker, id)) {
      const cell = this.widget(c);
      if (!(cell instanceof CodeCell)) continue;
      this.inFlight.add(c);
      const reply = await this.runKeepingHeight(cell).catch(() => undefined);
      const ok = !!reply && reply.content.status === 'ok';
      this.finished(c, ok);
      this.update();
      if (!ok) return;
    }
  }

  /** what the kernel reported about a cell */
  factsOf(id: string): CellFacts | undefined {
    return this.facts.get(id);
  }

  widget(id: string): Cell | undefined {
    return this.panel.content.widgets.find(w => w.model.id === id);
  }

  /** a cell's number on the page among code cells, from 1 */
  label(id: string): number {
    return this.order.indexOf(id) + 1;
  }

  dispose(): void {
    this.disposed = true;
    window.clearTimeout(this.timer);
    NotebookActions.executionScheduled.disconnect(this.onScheduled, this);
    NotebookActions.executed.disconnect(this.onExecuted, this);
    this.link?.dispose();
    Signal.clearData(this);
  }
}

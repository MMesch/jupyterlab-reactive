'use strict';
(self.rspackChunkjupyterlab_reactive = self.rspackChunkjupyterlab_reactive || []).push([
  [9],
  {
    j(e, t, s) {
      (s.r(t),
        s.d(t, {
          DEFAULTS: () => b,
          IReactive: () => P,
          ReactiveNotebook: () => E,
          Run: () => C,
          Tracker: () => a,
          default: () => D,
          downstream: () => u,
          fromFacts: () => c,
          fromKernel: () => f,
          outOfOrder: () => M,
          plan: () => $,
          prerequisites: () => y,
          previews: () => S,
          refusal: () => x,
          simulate: () => j,
          upstream: () => p
        }));
      var n = s('s'),
        i = s('A'),
        o = s('I'),
        r = s('F'),
        l = s('y');
      class a {
        dirty = new Set();
        everRan = new Set();
        gen = new Map();
        runs = new Map();
        names = new Map();
        seen = new Map();
        edited(e) {
          this.dirty.add(e);
        }
        ran(e, t, s) {
          if ((this.dirty.delete(t), this.everRan.add(t), this.runs.set(t, (this.runs.get(t) ?? 0) + 1), void 0 === s))
            this.gen.set(t, (this.gen.get(t) ?? 0) + 1);
          else for (let e of s) this.names.set(d(t, e), (this.names.get(d(t, e)) ?? 0) + 1);
          let n = new Map();
          for (let s of e.up.get(t) ?? []) n.set(h(s), this.token(s));
          this.seen.set(t, n);
        }
        forget() {
          (this.everRan.clear(), this.seen.clear());
        }
        remove(e) {
          (this.dirty.delete(e), this.everRan.delete(e), this.seen.delete(e));
        }
        hasRun(e) {
          return this.everRan.has(e);
        }
        needsRun(e, t, s = new Map()) {
          let n = s.get(t);
          if (void 0 !== n) return n;
          s.set(t, !0);
          let i = !this.everRan.has(t) || this.dirty.has(t) || e.blocked.has(t);
          if (!i) {
            let n = this.seen.get(t);
            for (let o of e.up.get(t) ?? [])
              if (n?.get(h(o)) !== this.token(o) || this.needsRun(e, o.from, s)) {
                i = !0;
                break;
              }
          }
          return (s.set(t, i), i);
        }
        changedFor(e, t) {
          return this.seen.get(t.to)?.get(h(t)) !== this.token(t);
        }
        stale(e) {
          let t = new Map();
          return new Set(e.order.filter(s => this.needsRun(e, s, t)));
        }
        clone() {
          let e = new a();
          return (
            (e.dirty = new Set(this.dirty)),
            (e.everRan = new Set(this.everRan)),
            (e.gen = new Map(this.gen)),
            (e.runs = new Map(this.runs)),
            (e.names = new Map(this.names)),
            (e.seen = new Map([...this.seen].map(([e, t]) => [e, new Map(t)]))),
            e
          );
        }
        token(e) {
          let t = this.gen.get(e.from) ?? 0;
          return 'name' !== e.kind
            ? `${t}/${this.runs.get(e.from) ?? 0}`
            : `${t}/${e.why.map(t => this.names.get(d(e.from, t)) ?? 0).join(',')}`;
        }
      }
      let d = (e, t) => `${e}\0${t}`,
        h = e => `${e.from}\0${e.kind}`;
      function c(e, t) {
        let s = new Map(e.map((e, t) => [e.id, t])),
          n = [],
          i = new Set(),
          o = new w();
        for (let t of e) t.error && n.push({ cell: t.id, kind: 'error', message: t.error });
        let r = e.filter(e => !e.error);
        if ('unique' === t) {
          let t = new Map();
          for (let s of r)
            for (let o of s.defines) {
              let r = t.get(o);
              void 0 === r
                ? t.set(o, s.id)
                : r !== s.id &&
                  (n.push({ cell: s.id, kind: 'conflict', message: `${o} is defined in [${m(e, r)}] already` }),
                  i.add(s.id));
            }
          for (let e of r)
            for (let s of e.uses) {
              let n = t.get(s);
              void 0 !== n && n !== e.id && o.add(n, e.id, 'name', s);
            }
        } else {
          let e = new Map();
          for (let t of r) {
            for (let s of t.uses) {
              let n = e.get(s);
              void 0 !== n && o.add(n, t.id, 'name', s);
            }
            for (let s of t.defines) e.set(s, t.id);
          }
        }
        let l = new Set(r.flatMap(e => e.handles ?? []));
        if (l.size) {
          let e = new Map(r.map(e => [e.id, e])),
            t = new Map(r.map(e => [e.id, new Set([...e.defines, ...e.uses].filter(e => l.has(e)))])),
            s = o.list().filter(e => 'name' === e.kind);
          for (let n = !0; n;)
            for (let i of ((n = !1), s)) {
              if (g(e.get(i.from))) continue;
              let s = t.get(i.to);
              for (let e of t.get(i.from)) s.has(e) || (s.add(e), (n = !0));
            }
          let n = new Map();
          for (let e of r)
            if (g(e))
              for (let s of [...t.get(e.id)].sort()) {
                let t = n.get(s);
                (void 0 !== t && o.add(t, e.id, 'handle', s), n.set(s, e.id));
              }
        }
        let a = r.filter(e => e.global);
        if (a.length) {
          let e = k(o.list());
          for (let t of a) {
            let n = p(e.up, t.id);
            for (let e of r) s.get(e.id) > s.get(t.id) && !n.has(e.id) && o.add(t.id, e.id, 'global', '');
          }
        }
        let d = new Map(e.map(e => [e.id, { id: e.id, effectful: g(e) }]));
        return v(
          e.map(e => e.id),
          d,
          o.list(),
          n,
          i
        );
      }
      function f(e, t, s, n = []) {
        let i = new Set(e),
          o = [];
        for (let e of t) e.error && o.push({ cell: e.id, kind: 'error', message: e.error });
        for (let e of n) o.push({ cell: e.cell, kind: 'kernel', message: e.message });
        let r = new w();
        for (let e of s)
          if (i.has(e.from) && i.has(e.to) && e.from !== e.to)
            for (let t of e.why.length ? e.why : ['']) r.add(e.from, e.to, e.kind, t);
        let l = new Map(t.map(e => [e.id, e])),
          a = new Map(e.map(e => [e, { id: e, effectful: l.get(e)?.effectful ?? !0 }]));
        return v(e, a, r.list(), o, new Set(n.map(e => e.cell)));
      }
      function p(e, t) {
        let s = new Set(),
          n = [t];
        for (; n.length;)
          for (let i of e.get(n.pop()) ?? []) s.has(i.from) || i.from === t || (s.add(i.from), n.push(i.from));
        return s;
      }
      function u(e, t) {
        let s = new Set(),
          n = [t];
        for (; n.length;) for (let i of e.get(n.pop()) ?? []) s.has(i.to) || i.to === t || (s.add(i.to), n.push(i.to));
        return s;
      }
      let g = e => e.effectful ?? !0,
        m = (e, t) => String(e.findIndex(e => e.id === t) + 1);
      class w {
        map = new Map();
        add(e, t, s, n) {
          if (e === t) return;
          let i = `${e}\0${t}\0${s}`,
            o = this.map.get(i);
          (o || this.map.set(i, (o = { from: e, to: t, kind: s, why: [] })), n && !o.why.includes(n) && o.why.push(n));
        }
        list() {
          return [...this.map.values()];
        }
      }
      function k(e) {
        let t = new Map(),
          s = new Map();
        for (let n of e)
          (t.has(n.to) || t.set(n.to, []),
            t.get(n.to).push(n),
            s.has(n.from) || s.set(n.from, []),
            s.get(n.from).push(n));
        return { up: t, down: s };
      }
      function v(e, t, s, n, i) {
        let { up: o, down: r } = k(s);
        for (let t of (function (e, t) {
          let s = new Map(),
            n = new Map(),
            i = new Set(),
            o = [],
            r = [],
            l = 0,
            a = d => {
              for (let e of (s.set(d, l), n.set(d, l++), o.push(d), i.add(d), t.get(d) ?? []))
                s.has(e.to)
                  ? i.has(e.to) && n.set(d, Math.min(n.get(d), s.get(e.to)))
                  : (a(e.to), n.set(d, Math.min(n.get(d), n.get(e.to))));
              if (n.get(d) === s.get(d)) {
                let t,
                  s = [];
                do ((t = o.pop()), i.delete(t), s.push(t));
                while (t !== d);
                s.length > 1 && r.push(s.sort((t, s) => e.indexOf(t) - e.indexOf(s)));
              }
            };
          for (let t of e) s.has(t) || a(t);
          return r;
        })(e, r)) {
          let s = t.map(t => `[${e.indexOf(t) + 1}]`).join(', ');
          for (let e of t)
            (n.push({ cell: e, kind: 'cycle', message: `the cells ${s} depend on each other` }), i.add(e));
        }
        return {
          order: e,
          nodes: t,
          edges: s,
          up: o,
          down: r,
          problems: n,
          blocked: i,
          rank: (function (e, t, s, n) {
            let i = new Map(e.map((e, t) => [e, t])),
              o = new Map();
            for (let s of e) n.has(s) || o.set(s, (t.get(s) ?? []).filter(e => !n.has(e.from)).length);
            let r = e.filter(e => 0 === o.get(e)),
              l = new Map();
            for (; r.length;) {
              r.sort((e, t) => i.get(e) - i.get(t));
              let e = r.shift();
              for (let t of (l.set(e, l.size), s.get(e) ?? [])) {
                if (!o.has(t.to)) continue;
                let e = o.get(t.to) - 1;
                (o.set(t.to, e), 0 === e && r.push(t.to));
              }
            }
            return l;
          })(e, o, r, i)
        };
      }
      function M(e, t) {
        let s = new Map(e.map(e => [e.id, e])),
          n = new Map(),
          i = new Map();
        for (let e of t) {
          let t = s.get(e);
          if (!t || t.error) continue;
          let o = new Map();
          for (let s of t.uses) {
            let t = n.get(s);
            void 0 !== t && t !== e && o.set(s, t);
          }
          for (let s of (i.set(e, o), t.defines)) n.set(s, e);
        }
        let o = [],
          r = new Map();
        for (let t of e) {
          if (t.error) continue;
          let e = i.get(t.id);
          if (e)
            for (let s of t.uses) {
              let n = e.get(s);
              void 0 !== n && n !== r.get(s) && o.push({ cell: t.id, name: s, saw: n, expected: r.get(s) });
            }
          for (let e of t.defines) r.set(e, t.id);
        }
        return o;
      }
      let b = { mode: 'run', prerequisites: 'auto' };
      function y(e, t, s) {
        let n = new Map();
        return [...p(e.up, s)].filter(s => !e.blocked.has(s) && t.needsRun(e, s, n)).sort((t, s) => R(e, t) - R(e, s));
      }
      function x(e, t) {
        return e.problems.filter(
          e => e.cell === t && ('cycle' === e.kind || 'conflict' === e.kind || 'kernel' === e.kind)
        );
      }
      class C {
        g;
        t;
        cell;
        settings;
        pending = new Set();
        done = [];
        offered;
        constructor(e, t, s, n = b) {
          ((this.g = e), (this.t = t), (this.cell = s), (this.settings = n));
          let i = 'off' === n.mode || 'off' === n.prerequisites ? [] : y(e, t, s);
          if (((this.offered = 'offer' === n.prerequisites ? i : []), 'auto' === n.prerequisites))
            for (let e of i) this.pending.add(e);
          this.pending.add(s);
        }
        next() {
          let e;
          for (let t of this.pending) (void 0 === e || R(this.g, t) < R(this.g, e)) && (e = t);
          return e;
        }
        ran(e) {
          if ((this.pending.delete(e), this.done.push(e), 'run' === this.settings.mode))
            for (let t of this.g.down.get(e) ?? []) {
              let e = t.to;
              !(
                this.done.includes(e) ||
                this.pending.has(e) ||
                this.g.blocked.has(e) ||
                this.g.nodes.get(e)?.effectful
              ) &&
                this.t.hasRun(e) &&
                this.t.changedFor(this.g, t) &&
                this.pending.add(e);
            }
        }
        sent(e) {
          this.pending.delete(e);
        }
        skip(e) {
          this.pending.delete(e);
        }
        failed(e) {
          (this.pending.delete(e), this.done.push(e));
          let t = new Set(),
            s = [e];
          for (; s.length;) for (let e of this.g.down.get(s.pop()) ?? []) t.has(e.to) || (t.add(e.to), s.push(e.to));
          for (let e of t) this.pending.delete(e);
        }
      }
      function $(e, t, s, n = b) {
        let i = x(e, s);
        return i.length ? { refused: i } : new C(e, t, s, n);
      }
      function j(e, t, s, n = b) {
        let i = t.clone(),
          o = $(e, i, s, n);
        if ('refused' in o) return [];
        for (let t = o.next(); void 0 !== t; t = o.next()) (i.ran(e, t), o.ran(t));
        return o.done;
      }
      function S(e, t, s = b) {
        return new Map(e.order.map(n => [n, Math.max(0, j(e, t, n, s).length - 1)]));
      }
      let R = (e, t) => e.rank.get(t) ?? Number.MAX_SAFE_INTEGER;
      class q {
        onMessage;
        onClose;
        comm = null;
        closed = !1;
        constructor(e, t, s, n) {
          ((this.onMessage = s), (this.onClose = n));
          try {
            ((this.comm = e.createComm('jupyterlab_reactive')),
              (this.comm.onMsg = e => this.onMessage(e.content.data)),
              (this.comm.onClose = () => {
                ((this.closed = !0), (this.comm = null), this.onClose());
              }),
              this.comm.open({ type: 'open', version: 1, cells: t }));
          } catch {
            ((this.closed = !0), (this.comm = null), queueMicrotask(() => this.onClose()));
          }
        }
        get open() {
          return !!this.comm && !this.closed;
        }
        send(e) {
          this.open && this.comm.send(e);
        }
        dispose() {
          (this.open && this.comm.close(), (this.comm = null), (this.closed = !0));
        }
      }
      let O = 'reactive',
        N = { mode: 'run', prerequisites: 'auto' };
      class E {
        panel;
        _changed = new l.Signal(this);
        get changed() {
          return this._changed;
        }
        status = 'connecting';
        hello = null;
        graph = null;
        tracker = new a();
        previews = new Map();
        outOfOrder = [];
        offered = [];
        unsupported = null;
        link = null;
        facts = new Map();
        kernelGraph = null;
        sources = new Map();
        reports = new Map();
        history = [];
        inFlight = new Set();
        runs = new Map();
        timer = 0;
        disposed = !1;
        constructor(e) {
          this.panel = e;
          let t = e.sessionContext;
          (t.ready.then(() => this.connect()),
            t.kernelChanged.connect(() => this.connect()),
            t.statusChanged.connect((e, t) => {
              ('restarting' === t || 'autorestarting' === t) && this.restart();
            }),
            e.content.model?.contentChanged.connect(() => this.schedule()),
            i.NotebookActions.executionScheduled.connect(this.onScheduled, this),
            i.NotebookActions.executed.connect(this.onExecuted, this),
            e.disposed.connect(() => this.dispose()));
        }
        get settings() {
          let e = this.panel.content.model?.getMetadata(O);
          return { ...N, ...(this.hello?.mode ? { mode: this.hello.mode } : {}), ...(e ?? {}) };
        }
        set settings(e) {
          (this.panel.content.model?.setMetadata(O, { mode: e.mode, prerequisites: e.prerequisites }), this.update());
        }
        connect() {
          (this.link?.dispose(), (this.link = null));
          let e = this.panel.sessionContext.session?.kernel;
          if (!e || this.disposed) return;
          ((this.status = 'connecting'),
            (this.hello = null),
            this.facts.clear(),
            (this.kernelGraph = null),
            (this.tracker = new a()),
            (this.history = []));
          let t = this.cellList();
          ((this.sources = new Map(t.map(e => [e.id, e.source ?? '']))),
            (this.link = new q(
              e,
              t,
              e => this.onKernel(e),
              () => {
                ('connecting' === this.status && (this.status = 'none'), this.update());
              }
            )),
            this._changed.emit());
        }
        restart() {
          (this.tracker.forget(), (this.history = []), this.inFlight.clear(), this.runs.clear(), this.update());
        }
        onKernel(e) {
          switch (e.type) {
            case 'hello':
              ((this.hello = e), (this.status = 'on'));
              break;
            case 'facts':
              for (let t of e.cells) this.facts.set(t.id, t);
              break;
            case 'graph':
              this.kernelGraph = e;
              break;
            case 'report':
              this.reports.set(e.cell, e.changed);
              return;
            case 'mode':
              this.settings = { ...this.settings, mode: e.mode };
              return;
            case 'forget':
              this.tracker.forget();
              break;
            case 'unsupported':
              ((this.status = 'unsupported'), (this.unsupported = e.versions));
              break;
            default:
              return;
          }
          this.update();
        }
        cellList() {
          let e = [];
          for (let t of this.panel.content.model?.cells ?? [])
            'code' === t.type && e.push({ id: t.id, kind: 'code', source: t.sharedModel.getSource() });
          return e;
        }
        get order() {
          return this.cellList().map(e => e.id);
        }
        schedule() {
          (window.clearTimeout(this.timer), (this.timer = window.setTimeout(() => this.sync(), 250)));
        }
        sync() {
          if (this.disposed) return;
          let e = this.cellList(),
            t = e.length !== this.sources.size,
            s = new Map(e.map(e => [e.id, e.source ?? '']));
          for (let [e, n] of s) {
            let s = this.sources.get(e);
            s !== n && ((t = !0), void 0 !== s && this.tracker.edited(e));
          }
          for (let e of this.sources.keys()) s.has(e) || ((t = !0), this.tracker.remove(e), this.facts.delete(e));
          ((this.sources = s), t && (this.link?.send({ type: 'cells', cells: e }), this.update()));
        }
        rebuild() {
          let e = this.order;
          if (this.hello?.supplies === 'graph' && this.kernelGraph) {
            let t = this.kernelGraph;
            this.graph = f(e, t.nodes, t.edges, t.problems);
          } else if (this.hello) {
            let t = e.map(e => this.facts.get(e) ?? { id: e, defines: [], uses: [], effectful: !0 }),
              s = this.hello.names ?? 'page';
            ((this.graph = c(t, s)), (this.outOfOrder = 'last' === s ? M(t, this.history) : []));
          } else this.graph = null;
        }
        update() {
          this.disposed ||
            (this.rebuild(),
            (this.previews =
              this.graph && 'off' !== this.settings.mode ? S(this.graph, this.tracker, this.settings) : new Map()),
            this._changed.emit());
        }
        stale() {
          return this.graph
            ? new Set([...this.tracker.stale(this.graph)].filter(e => this.tracker.hasRun(e)))
            : new Set();
        }
        get active() {
          return 'on' === this.status && !!this.graph && 'off' !== this.settings.mode;
        }
        onScheduled(e, t) {
          if (t.notebook !== this.panel.content || 'code' !== t.cell.model.type) return;
          this.sync();
          let s = t.cell.model.id;
          if ((this.inFlight.add(s), !this.active || !this.graph)) return;
          let n = $(this.graph, this.tracker, s, this.settings);
          if (!('refused' in n)) {
            (this.runs.set(s, n), (this.offered = n.offered));
            for (let e = n.next(); void 0 !== e && e !== s; e = n.next()) {
              if (this.inFlight.has(e)) {
                n.skip(e);
                continue;
              }
              (this.execute(e, n), n.sent(e));
            }
            this._changed.emit();
          }
        }
        onExecuted(e, t) {
          if (t.notebook !== this.panel.content || 'code' !== t.cell.model.type) return;
          let s = t.cell.model.id;
          this.finished(s, t.success);
          let n = this.runs.get(s);
          (n && (this.runs.delete(s), t.success ? n.ran(s) : n.failed(s), this.drain(n)), this.update());
        }
        finished(e, t) {
          (this.inFlight.delete(e),
            t &&
              this.graph &&
              (this.tracker.ran(this.graph, e, this.hello?.reports ? this.reports.get(e) : void 0),
              this.history.push(e)),
            this.reports.delete(e));
        }
        async drain(e) {
          for (let t = e.next(); void 0 !== t; t = e.next()) {
            if (this.inFlight.has(t)) {
              e.skip(t);
              continue;
            }
            if (!(await this.execute(t, e))) return;
          }
        }
        async execute(e, t) {
          let s = this.widget(e);
          if (!(s instanceof r.CodeCell)) return (t.skip(e), !1);
          this.inFlight.add(e);
          let n = !1;
          try {
            let e = await r.CodeCell.execute(s, this.panel.sessionContext);
            n = !e || 'ok' === e.content.status;
          } catch {
            n = !1;
          }
          return (this.finished(e, n), n ? t.ran(e) : t.failed(e), this.update(), n);
        }
        async runPrerequisites(e) {
          if (this.graph)
            for (let t of y(this.graph, this.tracker, e)) {
              let e = this.widget(t);
              if (!(e instanceof r.CodeCell)) continue;
              this.inFlight.add(t);
              let s = await r.CodeCell.execute(e, this.panel.sessionContext).catch(() => void 0),
                n = !!s && 'ok' === s.content.status;
              if ((this.finished(t, n), this.update(), !n)) return;
            }
        }
        factsOf(e) {
          return this.facts.get(e);
        }
        widget(e) {
          return this.panel.content.widgets.find(t => t.model.id === e);
        }
        label(e) {
          return this.order.indexOf(e) + 1;
        }
        isMarkdown(e) {
          return e instanceof r.MarkdownCell;
        }
        dispose() {
          ((this.disposed = !0),
            window.clearTimeout(this.timer),
            i.NotebookActions.executionScheduled.disconnect(this.onScheduled, this),
            i.NotebookActions.executed.disconnect(this.onExecuted, this),
            this.link?.dispose(),
            l.Signal.clearData(this));
        }
      }
      let A = 'jp-reactive-line',
        T = 'reactive';
      function F(e) {
        let t = e.panel.content.model?.getMetadata(T);
        return !!t?.view;
      }
      let I = (e, t) => `#${e.label(t)}`;
      function _(e, t) {
        let s = e.panel.content.widgets.findIndex(e => e.model.id === t);
        s < 0 || ((e.panel.content.activeCellIndex = s), e.panel.content.scrollToItem(s));
      }
      function W(e) {
        let t = e.graph,
          s = F(e);
        e.panel.toggleClass('jp-reactive-view', s);
        let n = e.stale(),
          i = e.panel.content.activeCell?.model.id,
          o = t && i ? p(t.up, i) : new Set(),
          r = t && i ? u(t.down, i) : new Set();
        for (let i of e.panel.content.widgets) {
          let l = i.model.id,
            a = 'code' === i.model.type;
          (i.toggleClass('jp-reactive-stale', a && n.has(l)),
            i.toggleClass('jp-reactive-blocked', a && !!t?.blocked.has(l)),
            i.toggleClass('jp-reactive-up', s && o.has(l)),
            i.toggleClass('jp-reactive-down', s && r.has(l)));
          let d = i.node.querySelector('.jp-InputPrompt');
          if (d) {
            let t = e.previews.get(l) ?? 0,
              s = [n.has(l) ? 'stale' : '', t > 0 ? `+${t}` : ''].filter(Boolean).join(' ');
            (s && a ? d.setAttribute('data-reactive', s) : d.removeAttribute('data-reactive'),
              d.setAttribute('title', t > 0 ? `running this cell also runs ${t} other cell${t > 1 ? 's' : ''}` : ''));
          }
          if ((i.node.querySelector(`:scope > .${A}`)?.remove(), a && t)) {
            let t = (function (e, t, s) {
              let n = e.graph,
                i = [],
                o = t => {
                  let s = document.createElement('span');
                  return (
                    (s.className = `${A}-ref`),
                    (s.textContent = I(e, t)),
                    (s.title = 'go to the cell'),
                    (s.onclick = s => {
                      (s.stopPropagation(), _(e, t));
                    }),
                    s
                  );
                };
              for (let e of n.problems.filter(e => e.cell === t))
                i.push([`${'error' === e.kind ? '' : '⛔ '}${e.message}`]);
              for (let s of e.outOfOrder.filter(e => e.cell === t))
                i.push([
                  `saw ${s.name} from `,
                  o(s.saw),
                  s.expected ? ', not from ' : ', below it',
                  ...(s.expected ? [o(s.expected), ' above it'] : [])
                ]);
              if (e.offered.length && e.panel.content.activeCell?.model.id === t) {
                let s = document.createElement('button');
                ((s.className = `${A}-button`),
                  (s.textContent = 'run them'),
                  (s.onclick = s => {
                    (s.stopPropagation(), e.runPrerequisites(t));
                  }),
                  i.push(['needs ', ...e.offered.flatMap((e, t) => [t ? ' ' : '', o(e)]), ' first ', s]));
              }
              if (s) {
                let s = (n.up.get(t) ?? []).filter(e => 'name' === e.kind);
                s.length &&
                  i.push(['uses ', ...s.flatMap((e, t) => [t ? ', ' : '', `${e.why.join(', ')} ← `, o(e.from)])]);
                let r = (n.down.get(t) ?? []).filter(e => 'name' === e.kind);
                r.length && i.push(['used by ', ...r.flatMap((e, t) => [t ? ' ' : '', o(e.to)])]);
                let l = (n.up.get(t) ?? []).filter(e => 'handle' === e.kind),
                  a = (n.down.get(t) ?? []).filter(e => 'handle' === e.kind);
                l.length || a.length
                  ? i.push([
                      '⚡ ',
                      ...l.flatMap((e, t) => [t ? ', ' : '', `${e.why.join(', ')} after `, o(e.from)]),
                      l.length && a.length ? ', ' : '',
                      ...a.flatMap((e, t) => [t ? ', ' : '', `${e.why.join(', ')} before `, o(e.to)])
                    ])
                  : n.nodes.get(t)?.effectful && e.hello?.effects && i.push(['⚡ effect']);
                let d = (n.up.get(t) ?? []).filter(e => 'global' === e.kind);
                d.length && i.push(['after ', ...d.flatMap((e, t) => [t ? ' ' : '', o(e.from)])]);
              }
              if (!i.length) return;
              let r = document.createElement('div');
              return (
                (r.className = A),
                i.forEach((e, t) => {
                  (t && r.append('  \xb7  '), r.append(...e));
                }),
                r
              );
            })(e, l, s);
            t && i.node.insertBefore(t, i.node.querySelector(':scope > .jp-Cell-outputWrapper'));
          }
        }
      }
      var L = s('Z');
      class B extends L.Widget {
        nb = null;
        constructor() {
          (super(),
            (this.id = 'jp-reactive-panel'),
            this.addClass('jp-reactive-panel'),
            (this.title.label = 'Cell graph'),
            (this.title.caption = 'How the cells of this notebook depend on each other'),
            (this.title.closable = !0));
        }
        showNotebook(e) {
          ((this.nb = e), this.update());
        }
        onAfterShow() {
          this.update();
        }
        onUpdateRequest() {
          this.node.textContent = '';
          let e = this.nb,
            t = e => {
              let t = document.createElement('p');
              ((t.textContent = e), this.node.appendChild(t));
            };
          if (!e) return t('Open a notebook to see how its cells depend on each other.');
          if ('none' === e.status)
            return t(
              "This notebook's kernel does not report what its cells define and use. For Python, load the analyser: %load_ext jupyterlab_reactive"
            );
          if ('unsupported' === e.status)
            return t(`This kernel speaks protocol ${e.unsupported?.join(', ')}: update jupyterlab-reactive.`);
          if (!e.graph) return t('Waiting for the kernel…');
          let s = e.order;
          if (!s.length) return t('No code cells yet.');
          this.node.appendChild(this.svg(e, s));
        }
        svg(e, t) {
          let s = e.graph,
            n = (function (e, t) {
              let s = new Map(e.map((e, t) => [e, t])),
                n = new Map(),
                i = 0,
                o = new Map();
              for (let e of t)
                s.has(e.from) &&
                  s.has(e.to) &&
                  (o.set(e.from, [...(o.get(e.from) ?? []), e.to]), o.set(e.to, [...(o.get(e.to) ?? []), e.from]));
              for (let t of e) {
                if (n.has(t)) continue;
                let e = [t];
                for (n.set(t, i); e.length;) for (let t of o.get(e.shift()) ?? []) n.has(t) || (n.set(t, i), e.push(t));
                i++;
              }
              let r = new Map();
              e.forEach((e, n) => {
                let i = 0;
                for (let o of t)
                  o.to === e && (s.get(o.from) ?? 1 / 0) < n && (i = Math.max(i, (r.get(o.from) ?? 0) + 1));
                r.set(e, i);
              });
              let l = [],
                a = 0;
              for (let t = 0; t < i; t++)
                ((l[t] = a), (a += Math.max(0, ...e.filter(e => n.get(e) === t).map(e => r.get(e))) + 1));
              let d = new Map();
              return e.map(e => {
                let t = l[n.get(e)] + r.get(e),
                  s = d.get(t) ?? 0;
                return (d.set(t, s + 1), { id: e, layer: t, column: s });
              });
            })(t, s.edges),
            i = new Map(n.map(e => [e.id, { x: 16 + 152 * e.column, y: 16 + 80 * e.layer }])),
            o = 32 + (Math.max(...n.map(e => e.column)) + 1) * 152 - 20 + 100,
            r = 32 + (Math.max(...n.map(e => e.layer)) + 1) * 80 - 46,
            l = (e, t) => {
              let s = document.createElementNS('http://www.w3.org/2000/svg', e);
              for (let [e, n] of Object.entries(t)) s.setAttribute(e, String(n));
              return s;
            },
            a = l('svg', { width: o, height: r, viewBox: `0 0 ${o} ${r}`, class: 'jp-reactive-graph' }),
            d = l('defs', {});
          for (let e of ['name', 'handle', 'global']) {
            let t = l('marker', {
              id: `jp-reactive-arrow-${e}`,
              viewBox: '0 0 10 10',
              refX: 9,
              refY: 5,
              markerWidth: 7,
              markerHeight: 7,
              orient: 'auto-start-reverse'
            });
            (t.appendChild(l('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: `jp-reactive-arrow-${e}` })),
              d.appendChild(t));
          }
          a.appendChild(d);
          let h = e.panel.content.activeCell?.model.id,
            c = h ? p(s.up, h) : new Set(),
            f = h ? u(s.down, h) : new Set(),
            g = e.stale();
          for (let e of s.edges) {
            let t,
              s,
              n,
              o = i.get(e.from),
              r = i.get(e.to);
            if (!o || !r) continue;
            if (r.y > o.y && r.y - o.y <= 80) {
              let [e, i, l, a] = [o.x + 66, o.y + 34, r.x + 66, r.y];
              ((t = `M ${e} ${i} C ${e} ${i + 23}, ${l} ${a - 23}, ${l} ${a}`), ([s, n] = [(e + l) / 2, (i + a) / 2]));
            } else {
              let [e, i, l, a] = [o.x + 132, o.y + 17, r.x + 132, r.y + 17],
                d = Math.max(e, l) + 20 + 10 * Math.min(4, Math.abs(a - i) / 80);
              ((t = `M ${e} ${i} C ${d} ${i}, ${d} ${a}, ${l} ${a}`), ([s, n] = [d, (i + a) / 2]));
            }
            let d = 'handle' === e.kind || 'global' === e.kind ? e.kind : 'name',
              p = (e.from === h || c.has(e.from)) && (e.to === h || f.has(e.to) || c.has(e.to));
            a.appendChild(
              l('path', {
                d: t,
                class: `jp-reactive-edge jp-reactive-edge-${d}${p ? ' jp-reactive-lit' : ''}`,
                'marker-end': `url(#jp-reactive-arrow-${d})`
              })
            );
            let u = l('text', { x: s + 4, y: n + 3, class: `jp-reactive-label jp-reactive-label-${d}` }),
              g = ('handle' === d ? '⚡ ' : '') + ('global' === d ? 'global' : e.why.join(', '));
            ((u.textContent = g.length > 22 ? g.slice(0, 21) + '…' : g), a.appendChild(u));
          }
          let m = t => e.factsOf(t);
          for (let n of t) {
            let t = i.get(n),
              o = n === h ? ' jp-reactive-active' : c.has(n) ? ' jp-reactive-up' : f.has(n) ? ' jp-reactive-down' : '',
              r = `${g.has(n) ? ' jp-reactive-node-stale' : ''}${s.blocked.has(n) ? ' jp-reactive-node-blocked' : ''}`,
              d = l('g', { class: `jp-reactive-node${o}${r}`, transform: `translate(${t.x} ${t.y})` });
            d.appendChild(l('rect', { width: 132, height: 34, rx: 5 }));
            let p = m(n),
              u = l('text', { x: 8, y: 14, class: 'jp-reactive-node-title' }),
              w = e.previews.get(n) ?? 0;
            u.textContent = `${I(e, n)}${s.nodes.get(n)?.effectful && e.hello?.effects ? ' ⚡' : ''}${g.has(n) ? ' stale' : ''}${w ? ` +${w}` : ''}`;
            let k = l('text', { x: 8, y: 28, class: 'jp-reactive-node-names' }),
              v = p?.error ? 'not analysed' : p?.defines.join(', ') || (p?.global ? 'global' : 'expression');
            k.textContent = v.length > 19 ? v.slice(0, 18) + '…' : v;
            let M = l('title', {});
            ((M.textContent = p
              ? `defines: ${p.defines.join(', ') || '-'}
uses: ${p.uses.join(', ') || '-'}` +
                (p.handles?.length
                  ? `
handles: ${p.handles.join(', ')}`
                  : '')
              : ''),
              d.append(M, u, k),
              d.addEventListener('click', () => _(e, n)),
              a.appendChild(d));
          }
          return a;
        }
      }
      let P = new o.Token('jupyterlab-reactive:IReactive'),
        G = ['off', 'mark', 'run'],
        z = { off: 'Reactive: off', mark: 'Reactive: mark', run: 'Reactive: run' },
        D = [
          {
            id: 'jupyterlab-reactive:plugin',
            description: 'Runs what a cell needs first and what depends on it after, from what the kernel reports',
            autoStart: !0,
            requires: [i.INotebookTracker],
            optional: [n.ICommandPalette],
            provides: P,
            activate: (e, t, s) => {
              let i = new WeakMap(),
                o = new B(),
                r = () => (t.currentWidget ? i.get(t.currentWidget) : void 0);
              if (
                (t.widgetAdded.connect((e, s) => {
                  let r = new E(s);
                  i.set(s, r);
                  let l = new n.ToolbarButton({
                    className: 'jp-reactive-toolbar',
                    label: z[r.settings.mode],
                    tooltip: 'Reactive mode: off, mark (dependents marked stale) or run (pure dependents run again)',
                    onClick: () => {
                      let e = r.settings;
                      r.settings = { ...e, mode: G[(G.indexOf(e.mode) + 1) % G.length] };
                    }
                  });
                  (s.toolbar.insertItem(10, 'reactive', l),
                    r.changed.connect(() => {
                      l.node.hidden = 'none' === r.status;
                      let e = l.node.querySelector('.jp-ToolbarButtonComponent-label');
                      (e && (e.textContent = z[r.settings.mode]), W(r), t.currentWidget === s && o.update());
                    }),
                    s.content.activeCellChanged.connect(() => {
                      (W(r), t.currentWidget === s && o.update());
                    }));
                }),
                t.currentChanged.connect(() => o.showNotebook(r() ?? null)),
                e.commands.addCommand('reactive:toggle-view', {
                  label: 'Show Cell Dependencies',
                  caption: 'Under each cell, what it uses and what uses it; the cell graph in the side panel',
                  isToggled: () => !!r() && F(r()),
                  isEnabled: () => !!r(),
                  execute: () => {
                    let t = r();
                    if (!t) return;
                    let s = !F(t);
                    (!(function (e, t) {
                      let s = e.panel.content.model;
                      if (!s) return;
                      let n = s.getMetadata(T) ?? {};
                      (s.setMetadata(T, { ...n, view: t }), W(e));
                    })(t, s),
                      s && (o.isAttached || e.shell.add(o, 'right', { rank: 900 }), e.shell.activateById(o.id)),
                      o.showNotebook(t));
                  }
                }),
                e.commands.addCommand('reactive:cycle-mode', {
                  label: 'Reactive Mode: Off, Mark or Run',
                  isEnabled: () => !!r(),
                  execute: () => {
                    let e = r();
                    if (!e) return;
                    let t = e.settings;
                    e.settings = { ...t, mode: G[(G.indexOf(t.mode) + 1) % G.length] };
                  }
                }),
                e.commands.addCommand('reactive:prerequisites', {
                  label: 'Reactive: Run What a Cell Needs Automatically',
                  isToggled: () => r()?.settings.prerequisites === 'auto',
                  isEnabled: () => !!r(),
                  execute: () => {
                    let e = r();
                    if (!e) return;
                    let t = e.settings;
                    e.settings = { ...t, prerequisites: 'auto' === t.prerequisites ? 'offer' : 'auto' };
                  }
                }),
                s)
              )
                for (let e of ['reactive:toggle-view', 'reactive:cycle-mode', 'reactive:prerequisites'])
                  s.addItem({ command: e, category: 'Notebook Operations' });
              let l = { get: e => i.get(e) };
              return ((globalThis.jupyterlabReactive = l), l);
            }
          }
        ];
    }
  }
]);

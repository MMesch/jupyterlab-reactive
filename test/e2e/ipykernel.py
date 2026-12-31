"""End to end with JupyterLab and ipykernel: the Python analyser loaded in a
cell (%load_ext jupyterlab_reactive) opens the comm itself, and the notebook
becomes reactive.

Needs jupyterlab, ipykernel, nbformat and playwright (python -m playwright
install chromium), with this extension installed in JupyterLab (pip install,
or a symlink from share/jupyter/labextensions/jupyterlab-reactive to
jupyterlab_reactive/labextension). Starts its own server:

    python3 test/e2e/ipykernel.py [--phone] [--shots DIR]

REACTIVE_KERNEL=xpython1 runs it on another kernelspec (xeus-python 1.0 here,
registered on JUPYTER_PATH): the analyser then opens the comm itself.
"""
import os
import subprocess
import sys
import tempfile
import time
import urllib.request

import nbformat
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PORT = 8813
PHONE = "--phone" in sys.argv
SHOTS = sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else None

results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail != "" else ""), flush=True)


work = tempfile.mkdtemp()
nb = nbformat.v4.new_notebook()
KERNEL = os.environ.get("REACTIVE_KERNEL", "python3")
nb.metadata["kernelspec"] = {"name": KERNEL, "display_name": KERNEL, "language": "python"}
for cid, src in [("load", "%load_ext jupyterlab_reactive"), ("x", "x = 1"), ("y", "y = x * 10"),
                 ("show", "print('y is', y)")]:
    c = nbformat.v4.new_code_cell(src)
    c.id = cid
    nb.cells.append(c)
# appended, so the cells above keep their indexes: a heading and two more users of x (a wide row by depth)
md = nbformat.v4.new_markdown_cell("## Extras")
md.id = "extras"
nb.cells.append(md)
for cid, src in [("z", "z = x + 2"), ("w", "w = x * 3")]:
    c = nbformat.v4.new_code_cell(src)
    c.id = cid
    nb.cells.append(c)
nbformat.write(nb, os.path.join(work, "reactive.ipynb"))

env = dict(os.environ, PYTHONPATH=ROOT + os.pathsep + os.environ.get("PYTHONPATH", ""),
           JUPYTERLAB_WORKSPACES_DIR=os.path.join(work, "ws"))
server = subprocess.Popen(
    ["jupyter", "lab", "--no-browser", f"--port={PORT}", "--IdentityProvider.token=", "--ServerApp.password=",
     "--LabApp.expose_app_in_browser=True", f"--ServerApp.root_dir={work}", "--allow-root"],
    env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(60):
        try:
            urllib.request.urlopen(f"http://localhost:{PORT}/lab")
            break
        except Exception:
            time.sleep(0.5)

    STATE = "(() => { const p = window.jupyterapp.shell.currentWidget; const r = globalThis.jupyterlabReactive?.get(p); return r ? r.status : 'missing'; })()"
    COUNTS = "window.jupyterapp.shell.currentWidget.content.widgets.map(c => c.model.executionCount)"

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        size = {"width": 390, "height": 844} if PHONE else {"width": 1280, "height": 800}
        page = browser.new_context(viewport=size, is_mobile=PHONE, has_touch=PHONE).new_page()
        page.goto(f"http://localhost:{PORT}/lab/tree/reactive.ipynb")
        page.wait_for_function("window.jupyterapp?.shell.currentWidget?.sessionContext?.session?.kernel?.status === 'idle'", timeout=90000)
        page.wait_for_timeout(1500)
        check("without the analyser: no reactivity (the kernel closed the comm)", page.evaluate(STATE) == "none", page.evaluate(STATE))

        def run(i):
            page.evaluate(f"(() => {{ const w = window.jupyterapp.shell.currentWidget; w.content.activeCellIndex = {i}; w.content.mode = 'command'; }})()")
            page.evaluate("window.jupyterapp.commands.execute('notebook:run-cell')")

        run(0)
        try:
            page.wait_for_function(f"{STATE} === 'on'", timeout=15000)
        except Exception:
            pass
        check("%load_ext in a cell: the analyser opens the comm, the notebook is reactive", page.evaluate(STATE) == "on", page.evaluate(STATE))

        # The facts arrive just after the hello.
        page.wait_for_function("globalThis.jupyterlabReactive.get(window.jupyterapp.shell.currentWidget).facts.size >= 4", timeout=15000)
        f = page.evaluate("Object.fromEntries([...globalThis.jupyterlabReactive.get(window.jupyterapp.shell.currentWidget).facts].map(([k, v]) => [k, v]))")
        check("facts: y uses x, print(y) is effectful, %load_ext is global",
              f["y"]["uses"] == ["x"] and f["show"]["effectful"] and f["load"]["global"], f)
        # Running the last cell runs what it needs first (x, then y).
        run(3)
        page.wait_for_function(f"{COUNTS}[3] !== null", timeout=20000)
        page.wait_for_timeout(1500)
        c = page.evaluate(COUNTS)
        check("running print(y) first runs x and y (prerequisites)", None not in c[1:4] and c[1] < c[2] < c[3], c)
        out = page.evaluate("window.jupyterapp.shell.currentWidget.content.widgets[3].node.querySelector('.jp-OutputArea').textContent")
        check("print(y) shows y is 10", "y is 10" in out, out)

        # Edit x and run it: y (pure) runs again, print (effectful) is marked stale.
        page.evaluate("window.jupyterapp.shell.currentWidget.content.widgets[1].model.sharedModel.setSource('x = 2')")
        page.wait_for_timeout(800)
        before = page.evaluate(COUNTS)
        run(1)
        page.wait_for_function(f"(() => {{ const c = {COUNTS}; return c[2] !== {before[2]}; }})()", timeout=20000)
        page.wait_for_timeout(1500)
        after = page.evaluate(COUNTS)
        check("changing x reruns y (pure)", after[2] != before[2], (before, after))
        check("print(y) is not rerun (effectful) ...", after[3] == before[3], (before, after))
        stale = page.evaluate("window.jupyterapp.shell.currentWidget.content.widgets[3].node.classList.contains('jp-reactive-stale')")
        check("... but marked stale", stale)
        if SHOTS:
            os.makedirs(SHOTS, exist_ok=True)
            page.screenshot(path=os.path.join(SHOTS, f"ipykernel-{'phone' if PHONE else 'desktop'}.png"))

        # ---- the cell graph (issue #3)
        page.evaluate("(() => { const w = window.jupyterapp.shell.currentWidget; w.content.activeCellIndex = 1; })()")
        mobile = PHONE and page.evaluate("!!document.querySelector('#jpm-nav')")
        NB = "[...window.jupyterapp.shell.widgets('main')].find(w => w.content?.widgets)"
        NCOUNTS = f"{NB}.content.widgets.map(c => c.model.executionCount)"
        if mobile:
            # jupyterlab-mobile lists the notebook toolbar's buttons in More
            page.locator('#jpm-nav [data-target="more"]').tap()
            page.wait_for_timeout(700)
            items = page.evaluate("[...document.querySelectorAll('.jpm-sheet-item')].map(e => e.textContent.trim())")
            check("phone: Graph is in More", any(i.startswith("Graph") for i in items), items)
            page.locator(".jpm-sheet-item", has_text="Graph").first.tap()
        else:
            shown = page.evaluate("(() => { const b = document.querySelector('.jp-reactive-toolbar-graph'); return !!b && !b.hidden; })()")
            check("Graph in the notebook toolbar", shown)
            page.locator(".jp-reactive-toolbar-graph").first.click()
        page.wait_for_selector(".jp-reactive-panel .jp-reactive-node", timeout=10000)
        page.wait_for_timeout(500)
        full = page.evaluate("(() => { const p = document.querySelector('.jp-reactive-panel'); const r = p.getBoundingClientRect(); return [p.classList.contains('jp-reactive-full'), Math.round(r.width), getComputedStyle(p.querySelector('.jp-reactive-back')).display]; })()")
        if PHONE:
            check("phone: the graph is full screen with a way back", full[0] and full[1] >= 380 and full[2] != "none", full)
        else:
            check("desktop: the graph is in the side panel, no back button", not full[0] and full[2] == "none", full)
        status = page.evaluate("Object.fromEntries([...document.querySelectorAll('.jp-reactive-node')].map(n => [n.dataset.cell, n.querySelector('.jp-reactive-node-status').textContent]))")
        check("node states: print(y) shows stale", status.get("show", "").startswith("stale"), status)
        card = page.evaluate("document.querySelector('.jp-reactive-card:not([hidden])')?.textContent || ''")
        check("the card opens on the active cell (#2 defines x, used by #3)", "defines x" in card and "used by #3" in card, card[:200])
        node = page.locator('.jp-reactive-node[data-cell="show"]')
        node.tap() if PHONE else node.click()
        page.wait_for_timeout(400)
        card = page.evaluate("document.querySelector('.jp-reactive-card:not([hidden])')?.textContent || ''")
        check("tap a node: its card (code, state, what it uses)", "print('y is', y)" in card and "stale" in card and "uses y" in card, card[:250])
        page.fill(".jp-reactive-find", "x")
        page.wait_for_timeout(400)
        found = page.evaluate("[document.querySelector('.jp-reactive-found').textContent, [...document.querySelectorAll('.jp-reactive-node-defines')].map(n => n.dataset.cell), [...document.querySelectorAll('.jp-reactive-node-uses')].map(n => n.dataset.cell)]")
        check("find x: defined in #2, used in #3, #5, #6", found[1] == ["x"] and found[2] == ["y", "z", "w"] and "defined in #2" in found[0], found)
        page.fill(".jp-reactive-find", "")
        before = page.evaluate(NCOUNTS)
        btn = page.locator(".jp-reactive-card-run")
        btn.tap() if PHONE else btn.click()
        page.wait_for_function(f"{NCOUNTS}[3] !== {before[3]}", timeout=20000)
        page.wait_for_timeout(1000)
        status = page.evaluate("document.querySelector('.jp-reactive-node[data-cell=\"show\"] .jp-reactive-node-status').textContent")
        check("Run in the card runs the cell; it is no longer stale", "stale" not in status, status)
        if PHONE:
            if SHOTS:
                page.screenshot(path=os.path.join(SHOTS, "graph-phone-open.png"))
            page.locator(".jp-reactive-back").tap()
            page.wait_for_timeout(600)
            back = page.evaluate("[window.jupyterapp.shell.currentWidget?.constructor?.name, !!document.querySelector('.jp-reactive-panel')?.isConnected, " + NB + ".content.activeCellIndex]")
            check("Back returns to the notebook, on the cell it was on (#2)", back[1] is False and back[2] == 1, back)
        # ---- layouts: notebook order (default), by depth, around this cell
        if PHONE:
            if not page.evaluate("!!document.querySelector('.jp-reactive-panel')?.isConnected"):
                page.evaluate("void window.jupyterapp.commands.execute('reactive:graph')")
                page.wait_for_selector(".jp-reactive-panel .jp-reactive-node", timeout=10000)
        page.wait_for_timeout(400)
        XS = "Object.fromEntries([...document.querySelectorAll('.jp-reactive-node')].map(n => [n.dataset.cell, n.getAttribute('transform').match(/[\\d.]+/g).map(Number)]))"
        opts = page.evaluate("[...document.querySelectorAll('.jp-reactive-layout option')].map(o => o.value + ':' + o.selected)")
        check("layouts: a picker with six, notebook order first", opts == ["page:true", "depth:false", "around:false", "out:false", "in:false", "close:false"], opts)
        names = page.evaluate("[...document.querySelectorAll('.jp-reactive-layout option')].map(o => o.textContent)")
        legend = page.evaluate("document.querySelector('.jp-reactive-legend')?.textContent || ''")
        check("the picker says Levels (not Depth); the legend says what boxes and arrows are", "Levels" in names and "Depth" not in names
              and "One box per code cell" in legend and "uses a name" in legend, [names, legend])
        xs = page.evaluate(XS)
        sections = page.evaluate("[...document.querySelectorAll('.jp-reactive-section')].map(t => t.textContent)")
        check("notebook order: one column, in page order, under the heading", len({v[0] for v in xs.values()}) == 1
              and [k for k, _ in sorted(xs.items(), key=lambda kv: kv[1][1])] == ["load", "x", "y", "show", "z", "w"]
              and sections == ["Extras"], [xs, sections])
        page.select_option(".jp-reactive-layout", "depth")
        page.wait_for_timeout(400)
        xs = page.evaluate(XS)
        cols = sorted({v[0] for v in xs.values()})
        check("by depth: cells that use x share rows, wrapped to fit", 1 < len(cols) <= (2 if PHONE else 9)
              and xs["y"][1] == xs["z"][1] if not PHONE else 1 < len(cols) <= 2, xs)
        # names only on the arrows of the cell in focus (they overlapped when all were shown)
        labels = page.evaluate("""[...document.querySelectorAll('.jp-reactive-label')].map(t => t.textContent)""")
        lit = page.evaluate("document.querySelectorAll('.jp-reactive-edge.jp-reactive-lit, .jp-reactive-edge.jp-reactive-cycle').length")
        check("levels: names only on the arrows of the cell in focus", len(labels) <= lit, [labels, lit])
        page.evaluate("document.querySelector('.jp-reactive-node[data-cell=\"y\"]').dispatchEvent(new MouseEvent('click', {bubbles: true}))")
        page.select_option(".jp-reactive-layout", "around")
        page.wait_for_timeout(400)
        xs = page.evaluate(XS)
        check("around y: only what y needs and what needs it", "y" in xs and "show" in xs and "x" in xs
              and "z" not in xs and "w" not in xs and xs["x"][1] < xs["y"][1] < xs["show"][1], xs)
        if SHOTS:
            page.screenshot(path=os.path.join(SHOTS, f"graph-around-{'phone' if PHONE else 'desktop'}.png"))
        # closeness: a force layout; no box overlaps another, and on a phone it fits across
        page.select_option(".jp-reactive-layout", "close")
        page.wait_for_timeout(500)
        boxes = page.evaluate("""[...document.querySelectorAll('.jp-reactive-node rect')].map(r => { const b = r.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; })""")
        overlap = [(i, j) for i in range(len(boxes)) for j in range(i) if boxes[i][0] < boxes[j][2] - 1 and boxes[j][0] < boxes[i][2] - 1 and boxes[i][1] < boxes[j][3] - 1 and boxes[j][1] < boxes[i][3] - 1]
        wide = page.evaluate("[+document.querySelector('.jp-reactive-graph').getAttribute('width'), document.querySelector('.jp-reactive-canvas').clientWidth]")
        check("closeness: every cell drawn, no box overlaps another", len(boxes) == 6 and not overlap, [len(boxes), overlap])
        if PHONE:
            check("closeness on a phone: about as wide as the screen", wide[0] <= wide[1] * 1.15, wide)
        if SHOTS:
            page.screenshot(path=os.path.join(SHOTS, f"graph-close-{'phone' if PHONE else 'desktop'}.png"))
        page.select_option(".jp-reactive-layout", "page")
        if SHOTS:
            page.screenshot(path=os.path.join(SHOTS, f"graph-{'phone' if PHONE else 'desktop'}.png"))

        # ---- by degree: most used first (x: used by y, z, w)
        page.select_option(".jp-reactive-layout", "out")
        page.wait_for_timeout(400)
        rows = page.evaluate("[...document.querySelectorAll('.jp-reactive-node')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map(n => [n.dataset.cell, n.querySelector('.jp-reactive-node-title').textContent])")
        check("most used: x first, with its count", rows[0][0] == "x" and rows[0][1].endswith("· 3"), rows)

        # ---- problems drawn on the graph. Python's rule (last) has no conflicts or cycles, so add one of
        # each to the live graph and redraw: w defines z again; show and y use each other.
        page.evaluate("""(() => { const nb = [...window.jupyterapp.shell.widgets('main')].find(w => w.content?.widgets);
          const r = globalThis.jupyterlabReactive.get(nb); const g = r.graph;
          g.problems.push({ cell: 'w', kind: 'conflict', message: 'z is defined in #5 already', with: ['z'], names: ['z'] });
          g.edges.push({ from: 'show', to: 'y', kind: 'name', why: ['q'] });
          g.problems.push({ cell: 'y', kind: 'cycle', message: 'the cells #3, #4 depend on each other', with: ['show'] });
          g.problems.push({ cell: 'show', kind: 'cycle', message: 'the cells #3, #4 depend on each other', with: ['y'] }); })()""")
        page.select_option(".jp-reactive-layout", "page")
        page.wait_for_timeout(400)
        drawn = page.evaluate("""[[...document.querySelectorAll('.jp-reactive-conflict')].map(p => p.dataset.cells),
          [...document.querySelectorAll('.jp-reactive-label-problem')].map(t => t.textContent),
          document.querySelectorAll('.jp-reactive-edge.jp-reactive-cycle').length]""")
        check("problems: a red link between the two cells defining z, labelled z, and the cycle's edges red",
              drawn[0] == ["w z"] and "z" in drawn[1] and drawn[2] == 2, drawn)
        if SHOTS:
            page.screenshot(path=os.path.join(SHOTS, f"graph-problems-{'phone' if PHONE else 'desktop'}.png"))
        lbl = page.locator("text.jp-reactive-label-problem", has_text="z").first
        lbl.dispatch_event("click")
        page.wait_for_timeout(300)
        card = page.evaluate("document.querySelector('.jp-reactive-card:not([hidden])')?.textContent || ''")
        check("tapping the conflict opens the cell that is blocked (#6)", card.startswith("#6") and "already" in card, card[:120])

        # ---- the line under each cell: Dependencies (toolbar; More on a phone) toggles only the lines
        if PHONE:
            page.locator(".jp-reactive-back").tap()
            page.wait_for_timeout(600)
        page.evaluate("void window.jupyterapp.commands.execute('reactive:toggle-view')")
        page.wait_for_timeout(600)
        lines = page.evaluate("""[[...document.querySelectorAll('.jp-NotebookPanel:not(.lm-mod-hidden) .jp-reactive-line')].filter(l => l.offsetHeight > 0).map(l => l.textContent.trim().slice(0, 60)),
          window.jupyterapp.shell.currentWidget?.id]""")
        check("Dependencies: the lines show under the cells, and the notebook stays in front", len(lines[0]) >= 3
              and any("uses x" in t for t in lines[0]) and lines[1] != "jp-reactive-panel", lines)
        if SHOTS:
            page.screenshot(path=os.path.join(SHOTS, f"lines-{'phone' if PHONE else 'desktop'}.png"))
        page.evaluate("void window.jupyterapp.commands.execute('reactive:toggle-view')")
        if PHONE:
            page.evaluate("void window.jupyterapp.commands.execute('reactive:graph')")
            page.wait_for_selector(".jp-reactive-panel .jp-reactive-node", timeout=10000)
            page.wait_for_timeout(400)

        # ---- a restart and a kernel change: the page opens its comm with the (new) kernel (#4)
        if PHONE and page.evaluate("!!document.querySelector('.jp-reactive-panel')?.isConnected && document.querySelector('.jp-reactive-panel').classList.contains('jp-reactive-full')"):
            page.locator(".jp-reactive-back").tap()
            page.wait_for_timeout(500)
        NBJ = "[...window.jupyterapp.shell.widgets('main')].find(w => w.content?.widgets)"
        reconnect = page.evaluate(f"""(async () => {{
          const nb = {NBJ}; const ctx = nb.sessionContext; const r = globalThis.jupyterlabReactive.get(nb);
          const opens = k => {{ const seen = []; k.anyMessage.connect((_, a) => {{ if (a.direction === 'send' && a.msg.header.msg_type === 'comm_open') seen.push(a.msg.content.target_name); }}); return seen; }};
          const idle = () => new Promise(res => {{ const t = setInterval(() => {{ if (ctx.session?.kernel?.status === 'idle') {{ clearInterval(t); res(); }} }}, 100); }});
          const loadExt = async () => {{ nb.content.activeCellIndex = 0; await window.jupyterapp.commands.execute('notebook:run-cell');
            for (let i = 0; i < 100 && r.status !== 'on'; i++) await new Promise(res => setTimeout(res, 100)); return r.status; }};
          const out = {{}};
          const afterRestart = opens(ctx.session.kernel);
          await ctx.restartKernel(); await idle(); await new Promise(res => setTimeout(res, 800));
          out.restartOpens = [...afterRestart];
          out.restartStatus = await loadExt();
          const old = ctx.session.kernel;
          await ctx.changeKernel({{ name: old.name }}); await idle(); await new Promise(res => setTimeout(res, 800));
          // linked to the new connection (reactive handles kernelChanged before a listener added here could)
          out.changeLinked = ctx.session.kernel !== old && r.linkedKernel === ctx.session.kernel;
          out.changeStatus = await loadExt();
          return out; }})()""")
        check("restart: the page opens its comm again; after %load_ext it's on", "jupyterlab_reactive" in reconnect["restartOpens"]
              and reconnect["restartStatus"] == "on", reconnect)
        check("kernel change: linked to the new kernel; after %load_ext it's on", reconnect["changeLinked"] and reconnect["changeStatus"] == "on", reconnect)
        if PHONE:
            page.evaluate("void window.jupyterapp.commands.execute('reactive:graph')")
            page.wait_for_selector(".jp-reactive-panel .jp-reactive-node", timeout=15000)
            page.wait_for_timeout(400)

        # ---- pinch to zoom (two fingers on the graph)
        if PHONE:
            cdp = page.context.new_cdp_session(page)
            r = page.evaluate("(r => [r.left + r.width / 2, r.top + r.height / 2])(document.querySelector('.jp-reactive-canvas').getBoundingClientRect())")
            w0 = page.evaluate("+document.querySelector('.jp-reactive-graph').getAttribute('width')")
            pts = lambda d: [{"x": r[0] - d, "y": r[1], "id": 1}, {"x": r[0] + d, "y": r[1], "id": 2}]
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts(30)})
            for d in range(36, 76, 6):
                cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": pts(d)})
                page.wait_for_timeout(30)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            page.wait_for_timeout(500)
            w1 = page.evaluate("+document.querySelector('.jp-reactive-graph').getAttribute('width')")
            check("pinch: spreading two fingers zooms the graph in", w1 > w0 * 1.5, [w0, w1])
        browser.close()
finally:
    server.terminate()
    server.wait()

print(f"{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)

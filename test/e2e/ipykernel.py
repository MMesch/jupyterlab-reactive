"""End to end with JupyterLab and ipykernel: the Python analyser loaded in a
cell (%load_ext jupyterlab_reactive) opens the comm itself, and the notebook
becomes reactive.

Needs jupyterlab, ipykernel, nbformat and playwright (python -m playwright
install chromium), with this extension installed in JupyterLab (pip install,
or a symlink from share/jupyter/labextensions/jupyterlab-reactive to
jupyterlab_reactive/labextension). Starts its own server:

    python3 test/e2e/ipykernel.py [--phone] [--shots DIR]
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
nb.metadata["kernelspec"] = {"name": "python3", "display_name": "Python 3", "language": "python"}
for cid, src in [("load", "%load_ext jupyterlab_reactive"), ("x", "x = 1"), ("y", "y = x * 10"),
                 ("show", "print('y is', y)")]:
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
        check("running print(y) first runs x and y (prerequisites)", None not in c[1:] and c[1] < c[2] < c[3], c)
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
        check("find x: defined in #2, used in #3", found[1] == ["x"] and found[2] == ["y"] and "defined in #2" in found[0], found)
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
        if SHOTS:
            page.screenshot(path=os.path.join(SHOTS, f"graph-{'phone' if PHONE else 'desktop'}.png"))
        browser.close()
finally:
    server.terminate()
    server.wait()

print(f"{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)

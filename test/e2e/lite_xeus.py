"""Reactivity with xeus-python in JupyterLite (the in-browser Python): the analyser loaded in a cell opens
the comm itself, and dependents re-run after an edit.

    XEUS_ENV=test/e2e/xeus/environment.yml bash test/e2e/build-site.sh /tmp/site-xeus
    python3 test/e2e/lite_xeus.py /tmp/site-xeus [--phone]

Needs playwright (python -m playwright install chromium). The site build needs jupyterlite-core and
jupyterlite-xeus, and network access to emscripten-forge.
"""
import functools
import http.server
import sys
import threading

from playwright.sync_api import sync_playwright

SITE = sys.argv[1]
PHONE = "--phone" in sys.argv
PORT = 8815

results = []


def check(name, ok, detail=None):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok or detail is None else f"  {detail}"), flush=True)


class Isolated(http.server.SimpleHTTPRequestHandler):
    """Cross-origin isolation: the kernel can only answer while stopped with it (SharedArrayBuffer)."""

    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        super().end_headers()

    def log_message(self, *a):
        pass


handler = functools.partial(Isolated, directory=SITE)
server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()

NB = "window.jupyterapp.shell.currentWidget"
STATUS = f"globalThis.jupyterlabReactive?.get({NB})?.status"


def outputs(page, i):
    return page.evaluate(f"{NB}.content.widgets[{i}].node.querySelector('.jp-OutputArea')?.textContent.trim() || ''")


def run(page, i):
    page.evaluate(f"({NB}.content.activeCellIndex = {i}, window.jupyterapp.commands.execute('notebook:run-cell'))")


try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        size = {"width": 390, "height": 844} if PHONE else {"width": 1280, "height": 900}
        page = browser.new_context(viewport=size, has_touch=PHONE, is_mobile=PHONE).new_page()
        errors = []
        # an error's message and the first file in its stack (which code it came from)
        page.on("pageerror", lambda e: errors.append(f"{e.message} @ {next((l.strip() for l in (e.stack or '').splitlines()[1:] if 'http' in l), '?')}"))
        page.goto(f"http://127.0.0.1:{PORT}/lab/index.html?path=xeus.ipynb")
        page.wait_for_function("window.jupyterapp?.shell?.currentWidget?.context?.path === 'xeus.ipynb'", timeout=90000)
        # the in-browser kernel takes a while to load
        try:
            page.wait_for_function(f"{NB}.sessionContext.session?.kernel?.status === 'idle'", timeout=180000)
        except Exception:
            print("   kernel:", page.evaluate(f"[{NB}.sessionContext.session?.kernel?.name, {NB}.sessionContext.session?.kernel?.status, Object.keys(window.jupyterapp.serviceManager.kernelspecs.specs?.kernelspecs || {{}})]"))
            raise
        kernel = page.evaluate(f"{NB}.sessionContext.session.kernel.name")
        check("the notebook runs on JupyterLite's xeus-python", kernel == "xpython", kernel)
        info = page.evaluate(f"{NB}.sessionContext.session.kernel.info.then(i => ({{debugger: i.debugger, features: i.supported_features, impl: i.implementation, version: i.implementation_version}}))")
        print("   kernel info:", info, flush=True)
        check("xeus-python 1.x, with a debugger (swatter)", str(info.get("version", "")).startswith("1.")
              and (info.get("debugger") or "debugger" in (info.get("features") or [])), info)

        run(page, 0)
        try:
            page.wait_for_function(f"{STATUS} === 'on'", timeout=60000)
        except Exception:
            pass
        status = page.evaluate(STATUS)
        check("%load_ext jupyterlab_reactive: the analyser opens the comm itself, the notebook is on",
              status == "on", [status, outputs(page, 0)[:300]])

        for i in (1, 2, 3):
            run(page, i)
            page.wait_for_function(f"(m => m.executionCount && m.executionState === 'idle')({NB}.content.widgets[{i}].model)", timeout=60000)
        page.wait_for_function(f"{NB}.content.widgets[3].node.querySelector('.jp-OutputArea')?.textContent.includes('y is 10')", timeout=60000)
        page.wait_for_timeout(1500)
        count = lambda i: page.evaluate(f"{NB}.content.widgets[{i}].model.executionCount")
        before = count(2)
        page.evaluate(f"{NB}.content.widgets[1].model.sharedModel.setSource('x = 2')")
        page.wait_for_timeout(800)
        run(page, 1)
        try:
            page.wait_for_function(f"{NB}.content.widgets[2].model.executionCount > {before}", timeout=30000)
        except Exception:
            pass
        page.wait_for_timeout(800)
        stale = page.evaluate(f"[...globalThis.jupyterlabReactive.get({NB}).stale()]")
        # print(y) has an effect: it isn't re-run by itself, it shows as stale (as with ipykernel)
        check("editing x and running it re-runs y; print(y), which has an effect, shows as stale",
              count(2) > before and stale == ["c4"], [before, count(2), stale])
        graph = page.evaluate("(() => { const b = document.querySelector('.jp-reactive-toolbar-graph'); return !!b && !b.hidden; })()")
        check("the Graph button shows", graph)

        # a restart: the comm comes back after %load_ext again
        page.evaluate(f"{NB}.sessionContext.restartKernel()")
        page.wait_for_timeout(2000)
        page.wait_for_function(f"{NB}.sessionContext.session?.kernel?.status === 'idle'", timeout=120000)
        run(page, 0)
        try:
            page.wait_for_function(f"{STATUS} === 'on'", timeout=60000)
        except Exception:
            pass
        check("after a restart, %load_ext connects again", page.evaluate(STATUS) == "on", page.evaluate(STATUS))
        # errors from the xeus kernel's own frontend (jupyterlite-xeus 8.0.0 on JupyterLite's 0.10 alpha) are
        # upstream: listed, not failed on
        upstream = [e for e in errors if "/@jupyterlite/xeus-extension/" in e]
        if upstream:
            print("   upstream errors (jupyterlite-xeus):", sorted({e.split(" @ ")[0] for e in upstream}), flush=True)
        ours = [e for e in errors if e not in upstream]
        check("no page errors (but the xeus kernel extension's own)", not ours, ours[:3])
        page.screenshot(path=f"/tmp/lite-xeus-{'phone' if PHONE else 'desktop'}.png")
        browser.close()
finally:
    server.shutdown()

print(f"{sum(results)}/{len(results)} passed")
sys.exit(0 if results and all(results) else 1)

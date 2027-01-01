# Working on jupyterlab-reactive

Notes for anyone changing the code, people and coding assistants alike.

## Commands

| What                                      | Command                                                                                          |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Install                                   | `npm install`                                                                                    |
| Build                                     | `npm run build` (tsc to `lib/`)                                                                  |
| Tests (examples and properties)           | `npm test`                                                                                       |
| Format / check                            | `npm run format` / `npm run lint`                                                                |
| Build the extension                       | `npm run build` with `JUPYTERLAB_CORE_PACKAGE` set to JupyterLab's `staging/package.json`        |
| Python analyser tests                     | `python3 -m unittest discover -s test/python` (the kernel tests need ipykernel)                  |
| End to end (JupyterLite, headless Chrome) | see "End-to-end tests" below                                                                     |
| Release                                   | versions in `package.json` and `pyproject.toml`, rebuild, a `CHANGELOG.md` section, tag `vX.Y.Z` |

## Layout

- `PROTOCOL.md`: the messages between kernel and front end. Change it first, code second.
- `src/graph/`: the cell graph and planning, with no JupyterLab in it (tested in Node):
  - `graph.ts`: the graph from a kernel's facts (naming rules `unique`, `page`, `last`; handles;
    global cells; conflicts and cycles) or from a graph the kernel sends; `rank` is the order cells run in
  - `state.ts`: `Tracker`, staleness by versions: a cell records the version of every input it saw when
    it ran, and needs to run if it never ran, was edited, or an input changed or needs to run itself.
    Run reports bump only the names that changed, so pruning dependents is the same rule.
  - `plan.ts`: `Run` (prerequisites, the cell, then dependents, one at a time; the front end runs each
    cell and tells the tracker and the run), `previews` (the +N), `refusal`
  - `order.ts`: out-of-order warnings for `last`
- `test/graph.test.mjs`: one example per rule and feature; `test/properties.test.mjs`: random
  notebooks, edits and runs against a model of a fresh run (fast-check)

- `src/notebook.ts`: one notebook made reactive: the comm (`link.ts`), cells and facts, graph and
  tracker; prerequisites are sent from `NotebookActions.executionScheduled` (JupyterLab sends the
  cell's own request right after, so they are ahead of it in the kernel's queue), dependents one by one
  after `executed`, through `CodeCell.execute`. The cell executor is not replaced.
- `src/view/`: `cells.ts` (stale marks, `+N` under the prompt, the line under each cell, upstream and
  downstream highlights), `panel.ts` (the cell graph's frame: side panel, or full screen on a narrow screen; the bar, the card, find a name, pinch), `draw.ts` (the graph as SVG: layout, headings, problems, edges, cells), `layout.ts` (its layouts: notebook order with headings and arc lanes, levels, around a cell, by in or out degree, closeness (a force layout); `test/layout.test.mjs`). Layout,
  drawing and colours come from jupyterlite-purescript-kernel's dependency view.
- `jupyterlab_reactive/analyser.py`: the Python analyser for ipykernel (`%load_ext jupyterlab_reactive`):
  facts from the source after IPython's transforms; loaded in a cell, it opens the comm itself
  (PROTOCOL.md, Transport). `test/python/`: its facts, and the comm in a real kernel.
- `src/index.ts`: the plugin, commands (`reactive:graph`, `reactive:toggle-view`, `reactive:cycle-mode`,
  `reactive:prerequisites`), the toolbar buttons (mode, Graph), the `IReactive` token (also on
  `globalThis.jupyterlabReactive`, read-only, for tests and the console)

## End-to-end tests

```
bash test/e2e/build-site.sh /tmp/site KERNEL_LABEXTENSION_OR_WHEEL...   # a JupyterLite site
python3 -m http.server 8811 -d /tmp/site &
node test/e2e/run.mjs 8811 quiri [--mobile] [--shots DIR]               # or: purescript
```

- quiri: build mmesch/quiri (`bash build.sh`), then pass
  `packages/jupyterlite/jupyterlite_quiri_kernel/labextension` and `packages/jupyter/quiri_kernel/labextension`.
- PureScript: `bash test/e2e/purescript-kernel.sh /tmp/purescript` builds the kernel with
  `purescript-kernel.patch` (its protocol plugin, offered upstream) and prints the folder to pass.
- JupyterLab with ipykernel and the Python analyser: `python3 test/e2e/ipykernel.py [--phone]` (starts its
  own server; needs this extension installed in JupyterLab and playwright). `REACTIVE_KERNEL=xpython1` (with
  its kernelspec on `JUPYTER_PATH`) runs it on xeus-python; the kernel tests in `test/python` take it too.
- xeus-python in JupyterLite: `XEUS_ENV=test/e2e/xeus/environment.yml bash test/e2e/build-site.sh /tmp/site-xeus`
  (needs JupyterLite 0.10, `pip install --pre jupyterlite-core`, jupyterlite-xeus and access to emscripten-forge's
  `6x` channel: xeus-python 1.x with its debugger), then `python3 test/e2e/lite_xeus.py /tmp/site-xeus
[--phone]` (it serves the site cross-origin isolated); CI runs it (`lite-xeus`).
- With jupyterlab-mobile too: add its wheel; `--mobile` runs in a phone viewport (390×844).
- The scenarios in `run.mjs` check prerequisites, dependents, stale marks, previews, reports, modes,
  the view, handles (PureScript) and conflicts refused by the kernel.

## Rules the code follows

- One graph: plans, previews, stale marks and the view all come from it. Never compute one of them
  another way.
- Only cells that have run since the kernel started run again as dependents; cells that never ran,
  effectful cells and blocked cells wait for the user (those that ran show as stale; a cell that never ran keeps its empty prompt).
- The front end never runs code in the kernel to learn facts.
- No code from jupyterlab-ripple. Code from jupyterlite-purescript-kernel and jupyterlab-mobile (same
  author, BSD-3) may move here.

## Properties

`test/properties.test.mjs` is the specification in executable form: a cell that is not stale shows what a
fresh run would; after a run the cell and what it needs are up to date; in a notebook of pure cells, one
edit and one run bring everything up to date; runs follow dependencies; previews count exactly; reports
only leave cells out, and only cells whose inputs did not change. When changing `plan.ts` or `state.ts`,
check that a deliberately broken version fails at least one property.

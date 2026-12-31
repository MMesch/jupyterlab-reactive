# jupyterlab-reactive

Reactive notebooks for any kernel: run a cell and the notebook runs what it needs first, reruns or
marks what depends on it, and shows how the cells depend on each other.

The kernel says what each cell defines and uses ([PROTOCOL.md](PROTOCOL.md)); this extension does
everything else, the same way for every language. For JupyterLab 4, Notebook 7 and JupyterLite, on
desktop and on phones.

Status: early. Works end to end in JupyterLite with quiri's kernel (formerly qurio) and the PureScript kernel (with a
patch offered upstream), and in JupyterLab with ipykernel and xeus-python 1.0 through the Python analyser, on desktop and in
jupyterlab-mobile's phone layout. Not on npm or PyPI yet.

## Install

Not on PyPI or npm yet. The built extension is in the repository, so
installing from GitHub needs no Node.js:

```bash
pip install git+https://github.com/mmesch/jupyterlab-reactive
jupyter labextension list              # should show jupyterlab-reactive enabled
```

This installs the JupyterLab extension and the Python analyser for
ipykernel (below). For JupyterLite, install it in the environment you build
the site from, before `jupyter lite build`.

## Python (ipykernel, xeus-python)

```python
%load_ext jupyterlab_reactive
```

in a notebook (or `c.InteractiveShellApp.extensions = ["jupyterlab_reactive"]` in an IPython profile, for
every ipykernel). With xeus-python (1.0) it works the same way, loaded in a cell: the analyser opens the comm
itself, as xeus-python can't take one the front end opens. The analyser reads each cell's source (after IPython's transforms, so magics are fine) and
reports what it defines and uses, whether it has effects (printing, files, the network, randomness, changing
an object in place, ...), and which objects it changes in place; Python's naming rule is `last`. It follows
names, not objects: a function that changes an object it was given is not seen as changing it.

## What you see

- Running a cell runs the stale cells it needs first, then the cells that depend on it (pure ones;
  cells with effects are marked stale and wait for you).
- Stale cells get an amber bar and dimmed output; `+N` under a prompt says how many other cells running
  it would run.
- **Show Cell Dependencies** (command palette): under each cell what it uses and from where, which cells
  use it, effects through shared handles; the cells upstream (blue) and downstream (green) of the active
  cell; and the cell graph.
- **Graph** (notebook toolbar; on a phone with jupyterlab-mobile, in More): the cell graph, in the side
  panel on a wide screen and full screen on a phone, with a way back to the notebook. Each cell shows its
  state (stale, not run, running, error, ⚡ effects, ⛔ problems, `+N`). Tap a cell for its card: its first
  lines and output, what it uses and from where, what uses it, and **Go to cell** / **Run** (with what it
  needs and its dependents, without moving the notebook). **Find a name** lights the cell that defines it
  and the cells that use it; tapping an edge finds the names it carries. Six layouts, remembered in the browser; a line under the bar says what the drawing shows (one box per
  code cell, an arrow: it uses a name defined there) and how the layout places the cells. **Notebook** (one cell
  per row in page order, under the notebook's headings, arrows as arcs on the right; the default), **Levels**
  (each cell one row below the cells it uses, wrapped to fit), **Around cell** (only the chosen cell, what it
  needs above and what needs it below), **Most used** and **Most inputs** (one cell per row, by how many cells
  use it or it uses, the count on each cell), **Closeness** (a force layout: connected cells drawn close
  together, as wide as the screen). Names show on the arrows of the cell in focus and of a name searched for.
  Problems are drawn: a cycle's arrows in red, and a red dashed link labelled with the name between two cells
  that define the same name. Pinch to zoom, or − / +.
- A toolbar button for the mode: off, mark (dependents only marked) or run. The mode is kept in the
  notebook.

## Plan

- the front end: the dependency graph (pure, unit-tested), running prerequisites and dependents,
  previews on the Run button, stale marks, the view under each cell and the side panel
- the Python analyser as a bolt-on for ipykernel (`%load_ext jupyterlab_reactive`): done
- kernels that speak the protocol themselves: quiri, jupyterlite-purescript-kernel

## Licence

BSD 3-Clause, see [LICENSE](LICENSE).

# jupyterlab-reactive

Reactive notebooks for any kernel: run a cell and the notebook runs what it needs first, reruns or
marks what depends on it, and shows how the cells depend on each other.

The kernel says what each cell defines and uses ([PROTOCOL.md](PROTOCOL.md)); this extension does
everything else, the same way for every language. For JupyterLab 4, Notebook 7 and JupyterLite, on
desktop and on phones.

Status: early. Works end to end in JupyterLite with qurio's kernel and the PureScript kernel (with a
patch offered upstream), on desktop and in jupyterlab-mobile's phone layout. Not on npm or PyPI yet; the
Python analyser for ipykernel is next.

## What you see

- Running a cell runs the stale cells it needs first, then the cells that depend on it (pure ones;
  cells with effects are marked stale and wait for you).
- Stale cells get an amber bar and dimmed output; `+N` under a prompt says how many other cells running
  it would run.
- **Show Cell Dependencies** (command palette): under each cell what it uses and from where, which cells
  use it, effects through shared handles; the cells upstream (blue) and downstream (green) of the active
  cell; the cell graph in the side panel.
- A toolbar button for the mode: off, mark (dependents only marked) or run. The mode is kept in the
  notebook.

## Plan

- the front end: the dependency graph (pure, unit-tested), running prerequisites and dependents,
  previews on the Run button, stale marks, the view under each cell and the side panel
- the Python analyser as a bolt-on for ipykernel (`%load_ext jupyterlab_reactive`)
- kernels that speak the protocol themselves: qurio, jupyterlite-purescript-kernel

## Licence

BSD 3-Clause, see [LICENSE](LICENSE).

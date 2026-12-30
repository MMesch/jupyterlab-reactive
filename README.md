# jupyterlab-reactive

Reactive notebooks for any kernel: run a cell and the notebook runs what it needs first, reruns or
marks what depends on it, and shows how the cells depend on each other.

The kernel says what each cell defines and uses ([PROTOCOL.md](PROTOCOL.md)); this extension does
everything else, the same way for every language. For JupyterLab 4, Notebook 7 and JupyterLite, on
desktop and on phones.

Status: early. The protocol is a draft; the graph logic (`src/graph`) is written and tested; the
JupyterLab front end is next.

## Plan

- the front end: the dependency graph (pure, unit-tested), running prerequisites and dependents,
  previews on the Run button, stale marks, the view under each cell and the side panel
- the Python analyser as a bolt-on for ipykernel (`%load_ext jupyterlab_reactive`)
- kernels that speak the protocol themselves: qurio, jupyterlite-purescript-kernel

## Licence

BSD 3-Clause, see [LICENSE](LICENSE).

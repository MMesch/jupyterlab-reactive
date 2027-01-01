# Changelog

## 0.1.0

The first release. Reactive notebooks for any kernel: the kernel says what
each cell defines and uses, and the notebook does the rest, the same way for
every language.

- **Protocol** ([PROTOCOL.md](PROTOCOL.md)): a comm between the kernel and
  the notebook. The kernel reports facts (what a cell defines, uses and
  changes, whether it has effects) or a graph, and run reports; naming rules
  (`last`, `unique`), markdown cells, versions. Kernels that always open the
  comm themselves are supported, and it reconnects after a restart or a
  kernel change.
- **Running:** running a cell runs what it needs first and re-runs what
  depends on it; cells with effects are marked stale instead of re-run.
  Autorun, a per-notebook choice.
- **Cell graph:** one box per code cell with its state (stale, not run,
  running, error, effects, problems), arrows from definitions to uses, six
  layouts (Notebook with its headings, Levels, Around cell, Most used, Most
  inputs, Closeness), find, zoom and pinch, and a card per cell (Go to cell,
  Run). Full screen on phones.
- **Dependencies:** a line under each cell with what it uses and from where,
  and what uses it.
- **Problems:** cycles and names defined twice are drawn and explained.
- **Python:** an analyser for ipykernel and xeus-python 1.0
  (`%load_ext jupyterlab_reactive`), in JupyterLab and in JupyterLite.
- Works with quiri's kernel and the PureScript kernel, on desktop and in
  jupyterlab-mobile's phone layout.

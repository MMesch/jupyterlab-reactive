# The cell graph protocol (draft, version 1)

How a kernel tells the notebook how its cells depend on each other, so the notebook can keep outputs in
step with the code: run what a cell needs first, rerun or mark what depends on it, and draw the cells'
dependency graph. This is a draft for review; nothing is implemented yet.

## The layers

There is one graph per notebook. Everything the extension does comes from it, by the same code for
every kernel: what to run first, what to rerun, what to mark stale, the `+N` previews on the Run
buttons, the lines under each cell and the side panel. The plan and the view cannot disagree, because
they are computed from the same thing.

The kernel chooses which layer it supplies:

1. **Facts**: per cell, the names it defines and uses, whether it has effects, which shared handles it
   touches. The front end builds the graph from them by the kernel's naming rule (below). The easy way
   in for most kernels.
2. **Graph**: for a kernel that knows more than facts can say, the graph itself: nodes (cells, pure or
   effectful) and edges, each with its reason. The front end takes it as given.

And, optionally, after each run:

3. **Run report**: which of the cell's names actually changed value. A dependent that uses only names
   that came out the same need not rerun: the front end prunes the propagation, and the view shows it.

Who supplies the facts or the graph:

- the kernel itself (a compiler knows them exactly: quiri, PureScript), or
- a bolt-on analyser loaded into an existing kernel, answering the same messages (for ipykernel:
  `%load_ext jupyterlab_reactive`). Other languages can have their own bolt-ons.

The front end never runs code in the kernel to find out anything. A kernel that does not answer gets no
reactivity, and the cell graph button says that this kernel does not report dependencies (with a hint
about a bolt-on where one exists for its language).

## Transport

A Jupyter comm, opened by the front end when a notebook's kernel starts or restarts:

- target name: `jupyterlab_reactive` (our own namespace, not `jupyter.*`)
- every message is a JSON object with a `type`
- both sides ignore message types and fields they do not know
- comms exist in Jupyter servers and in JupyterLite kernels alike; nothing here needs a server

A kernel with no comm target `jupyterlab_reactive` closes the comm (the usual answer to an unknown
target): the front end then knows that nothing will come.

The kernel may also open the comm itself, with a `hello` as its data. A bolt-on loaded after the
notebook opened does this (`%load_ext jupyterlab_reactive` in a cell): the front end's own `open` was
refused before the bolt-on existed. The front end registers the target `jupyterlab_reactive` for this,
takes the kernel's comm as the notebook's comm (closing its own, if any), and answers with `cells`, the
full list, since the kernel has not seen `open`. A kernel opens the comm itself only when no front end
has opened one, so in the usual case there is never more than one.

Some kernels can't take a comm the front end opens (xeus-python fails on one opened to a Python
target): there the kernel always opens it, and the front end's own `open` gets no answer. The front end
also opens its comm again after a restart (once the kernel is idle) and with a new kernel, unless the
kernel opened one first.

## Versions

- One integer, `version`, changes only for breaking changes. The front end sends the highest version
  it speaks in `open`; the kernel answers in `hello` with the highest version both speak.
- Everything else is announced as flags in `hello` (`effects`, `handles`, `markdown`, `reports`, ...).
  New optional fields and messages do not change the version.
- No common version: the kernel sends `unsupported` with the versions it speaks and closes the comm;
  the front end tells the user which side to update ("this kernel speaks protocol 2: update
  jupyterlab-reactive", or the other way round).

## Messages from the front end

### `open`

The data of `comm_open`: the notebook's cells in page order.

```json
{
  "type": "open",
  "version": 1,
  "cells": [
    { "id": "a1", "kind": "code", "source": "x = 1" },
    { "id": "m1", "kind": "markdown", "expressions": ["round x"] }
  ]
}
```

Markdown cells take part only when jupyterlab-myst is installed (the front end checks for its plugin
when the notebook opens) and the kernel sets `markdown` in `hello`; otherwise they are never sent and
none of this code runs. Then they are sent only as the expressions they contain: the front end finds
MyST's inline `` {eval}`expr` `` and sends each `expr`, which the kernel analyses like code (it knows
nothing about MyST). When an upstream cell changes, the front end asks jupyterlab-myst to evaluate those
markdown cells again. This part is its own small plugin, so a site can leave it out.

### `cells`

The same list again after an edit, a move, an insertion or a deletion (debounced, at most a few times a
second). The kernel answers with `facts` (or `graph`) for what changed. Deleted cells are simply
missing; a kernel that keeps definitions per cell may forget them.

### `ran`

After the front end ran cells on its own (prerequisites, dependents), so a kernel whose facts come from
running (`analyses: "run"`) can bring them up to date.

```json
{ "type": "ran", "cells": ["a1", "b2"] }
```

## Messages from the kernel

### `hello`

The first answer: what the kernel supplies.

```json
{
  "type": "hello",
  "version": 1,
  "language": "purescript",
  "supplies": "facts",
  "names": "unique",
  "analyses": "source",
  "effects": true,
  "handles": true,
  "markdown": false,
  "reports": false
}
```

- `supplies`: `facts` or `graph`
- `names`: the naming rule, used with `facts` (see below)
- `analyses`: `source` (known from the source, before anything runs) or `run` (known or refined only
  after a cell ran, e.g. an analyser that records what a cell actually touched)
- `effects`, `handles`: whether facts carry them (without `effects`, every cell counts as effectful)
- `markdown`: send markdown expressions in `open` and `cells`
- `reports`: the kernel sends a `report` after each run

### `facts`

About one or more cells.

```json
{
  "type": "facts",
  "cells": [
    {
      "id": "a1",
      "defines": ["counter"],
      "uses": ["Ref.new"],
      "effectful": true,
      "handles": ["counter"],
      "global": false,
      "error": null
    }
  ]
}
```

- `defines`, `uses`: names as the language writes them (qualified where it qualifies them)
- `effectful`: running the cell may do something besides computing values (print, use the network,
  change a handle, draw random numbers). When in doubt, `true`.
- `handles`: names whose values are shared mutable things (a `Ref`, a DOM element, a Python object that
  methods change). Effectful cells that touch the same handle depend on each other in page order: a
  cell that changes a counter makes a later cell that reads it stale.
- `global`: the cell changes something that later cells may depend on without naming it (imports, type
  class instances, `%matplotlib`, `from x import *`): every cell after it that is not upstream of it
  depends on it.
- `error`: the cell could not be analysed (a syntax error): it has no facts, and the view says why.

### `graph`

The whole graph, from a kernel that supplies one (sent again whenever it changes).

```json
{
  "type": "graph",
  "nodes": [
    { "id": "a1", "effectful": false },
    { "id": "b2", "effectful": true, "error": null }
  ],
  "edges": [{ "from": "a1", "to": "b2", "kind": "name", "why": ["x"] }]
}
```

- `kind`: `name` (uses what the other defines), `handle` (both touch a shared handle), `global`, or a
  kernel's own kind (shown with its `why`, treated like `name`)
- conflicts and cycles, if the kernel's rules forbid them, are reported as `problems`:
  `{ "cell": "b2", "message": "x is defined in [1] already" }`

### `report`

After a cell ran (only with `reports`): the names it defines whose values changed. A name not listed
kept its value.

```json
{ "type": "report", "cell": "a1", "changed": ["x"] }
```

### `forget`

The kernel lost its state (a restart): every cell is stale until it runs again.

### `unsupported`

No common version: `{ "type": "unsupported", "versions": [2] }`, then the kernel closes the comm.

## Naming rules

What a use of a name refers to when several cells define it (with `supplies: "facts"`):

- `unique`: a name may be defined by one cell only. A second definition is a conflict, shown in the view
  and refused before the cell reaches the kernel. Cycles are refused the same way. (PureScript)
- `page`: the nearest definition above the use, in page order. (quiri)
- `last`: Python's: whatever ran last wins, wherever it is on the page. Planning follows page order, as
  under `page`, because the point is that the notebook looks like a run from top to bottom. The front
  end knows which cells ran in which order, and where the definition a cell actually saw is not the one
  above it, the view says so ("[3] saw x from [5], below it") and offers to rerun in page order.

## What the front end does

From the one graph (pure logic, unit-tested, no JupyterLab in it):

- **running a cell**: first the cells it needs that have not run since they changed (prerequisites, in
  order), then the cell, then what depends on it: pure cells rerun, effectful cells are marked stale.
  With reports, dependents whose inputs all kept their values are left alone.
- **settings**, per notebook and kept in its metadata: mode `off`, `mark` (dependents only marked
  stale) or `run`; prerequisites run automatically or only offered; pure dependents rerun or only marked
- **previews**: for every cell, how many other cells running it would run (`+N` on its Run button)
- **the view**: under each cell what it uses and from where (`uses counter ← [3]`), which cells use it,
  effect order; selecting a cell highlights what it depends on and what depends on it; a side panel
  draws the graph, and a click selects the cell; conflicts, cycles and out-of-order runs are marked
- cells run through the notebook's normal run commands, one after another. The extension does not
  replace JupyterLab's cell executor, so it can be installed beside other extensions.
- desktop and phone: the same graph, a layout for each

## Where this comes from

It joins two earlier versions by the same author into one extension that works with any kernel:

- jupyterlite-purescript-kernel's reactive notebooks and dependency view (comm `purescript.reactive`):
  facts from the compiler, unique names, effects and handles, the view and the side panel
- jupyterlab-mobile's run plans (comm `jupyter.run_plan`): prerequisites, previews, mark and rerun
  modes, the Python analyser, and quiri's kernel, which answers them today

Both move to this protocol (the Python analyser and quiri send facts instead of plans); their old comm
targets keep working for one release.

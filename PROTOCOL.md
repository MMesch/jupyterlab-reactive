# The cell facts protocol (draft, version 0)

How a kernel tells the notebook what each cell defines and uses, so the notebook can keep outputs in
step with the code: run what a cell needs first, rerun or mark what depends on it, and draw the cells'
dependency graph. This is a draft for review; nothing is implemented yet.

## The split

- **The kernel reports facts** about each cell: the names it defines and uses, whether it has effects,
  which shared handles it touches. It does nothing else. Facts come from the kernel itself (a compiler
  knows them exactly) or from a bolt-on analyser loaded into an existing kernel (for Python:
  `%load_ext jupyterlab_reactive`).
- **The front end owns the graph**: order, cycles, conflicts, what a change reaches, what to run first,
  previews (`+N` on the Run button), stale marks, the view under each cell and the side panel. Every
  kernel gets the same behaviour.
- The front end never runs code in the kernel to find out facts. A kernel that does not answer gets no
  reactivity, only a note saying so.

## Transport

A Jupyter comm, opened by the front end when a notebook's kernel starts or restarts:

- target name: `jupyterlab_reactive` (our own namespace, not `jupyter.*`)
- every message is a JSON object with a `type`; unknown types are ignored by both sides
- comms exist in Jupyter servers and in JupyterLite kernels alike; nothing here needs a server

A kernel that has no comm target `jupyterlab_reactive` closes the comm (the usual answer to an unknown
target): the front end then knows that no facts will come.

## Messages

### Front end → kernel

`open` (the data of `comm_open`)

```json
{ "type": "open", "version": 0, "cells": [{ "id": "a1", "source": "x = 1", "kind": "code" }] }
```

The notebook's cells in page order. Markdown cells are included (`kind: "markdown"`) only for kernels
that asked for them in `hello` (inline expressions refer to names too).

`cells`: the same list again after an edit, a move, an insertion or a deletion (debounced, at most a few
times a second). The kernel answers with `facts` for the cells whose source it has not analysed yet.
Deleted cells are simply missing; a kernel that keeps definitions per cell may forget them.

`ran`: sent after the front end has run cells on its own (prerequisites, dependents), so a kernel that
learns facts while running (see `analyses` below) can update them:

```json
{ "type": "ran", "cells": ["a1", "b2"] }
```

### Kernel → front end

`hello`: the first answer, what the kernel supports:

```json
{
  "type": "hello",
  "version": 0,
  "language": "purescript",
  "names": "unique",
  "analyses": "source",
  "effects": true,
  "handles": true,
  "markdown": false
}
```

- `names`: what a use of a name refers to when several cells define it
  - `unique`: a name may be defined by one cell only; a second definition is a conflict (PureScript)
  - `page`: the nearest definition above the use, in page order (qurio)
  - `last`: whatever ran last, as Python sees it; the graph follows page order as the best guess and
    marks such names as ambiguous in the view
- `analyses`: `source` (facts come from the source, before anything runs) or `run` (facts are known or
  refined only after a cell ran, e.g. a dynamic language that records what it actually touched)
- `effects`, `handles`: whether the facts below carry them
- `markdown`: whether the kernel wants markdown cells in `open` and `cells`

`facts`: about one or more cells:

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

- `defines`, `uses`: names, as the language writes them (qualified where it qualifies them)
- `effectful`: running the cell may do something besides computing values (print, ask the network,
  change a handle, draw random numbers). Pure cells are rerun when what they use changes; effectful
  ones are marked stale and wait for the user. Kernels that do not know say `true`.
- `handles`: names whose values are shared mutable things (a `Ref`, a DOM element, a Python object
  that methods change). Effectful cells that touch the same handle depend on each other in page order:
  a cell that changes a counter makes a later cell that reads it stale.
- `global`: the cell changes something every later cell may depend on without naming it (imports,
  type class instances, `%matplotlib`, `from x import *`): everything after it that is not upstream
  of it is affected
- `error`: the cell could not be analysed (a parse error): it has no facts, and the view says why

`forget`: the kernel lost its state (a restart): everything is stale until it runs again.

```json
{ "type": "forget" }
```

## What the front end does with the facts

Built from `facts` and the page order (pure logic, unit-tested, no JupyterLab in it):

- **edges**: cell B depends on cell A if B uses a name A defines (by the `names` rule), or both are
  effectful and touch the same handle (A above B), or A is `global` and above B
- **conflicts and cycles** (`unique` rule): shown in the view, and running the cell is refused with the
  reason, before it reaches the kernel
- **running a cell**: first the cells it needs that have not run since they changed (prerequisites, in
  order), then the cell, then what depends on it: pure cells rerun, effectful ones marked stale
- **modes**, per notebook and kept in its metadata: `off`, `mark` (dependents are only marked stale),
  `run` (as above)
- **previews**: for every cell, how many other cells running it would run (`+N` on its Run button)
- **the view**: under each cell what it uses and from where (`uses counter ← [3]`), which cells use it,
  effect order; selecting a cell highlights its upstream and downstream cells; a side panel draws the
  graph and a click selects the cell
- cells run through the notebook's normal run commands, one after another: the extension does not
  replace JupyterLab's cell executor, so it can be installed beside other extensions

## Where this comes from

It joins two earlier versions by the same author into one kernel-independent extension:

- jupyterlite-purescript-kernel's reactive notebooks and dependency view (comm `purescript.reactive`):
  facts from the compiler, unique names, effects and handles, the view and side panel
- jupyterlab-mobile's run plans (comm `jupyter.run_plan`): prerequisites, previews, mark and rerun
  modes, the Python analyser, and qurio's kernel, which answers them today

Both move to this protocol; their old comm targets keep working for one release.

## Open questions

1. Should a kernel be able to send its own plan (what to run), for semantics the facts cannot say?
   The draft says no: one behaviour for every kernel is the point.
2. Names in markdown: `{eval}` expressions (MyST) use names; should markdown cells take part in the
   graph (rerendered when a name they show changes)?
3. Version negotiation: the front end sends the highest version it knows, the kernel answers with the
   one it speaks; a lower one means only the fields of that version.

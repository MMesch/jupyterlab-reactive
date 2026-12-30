# Working on jupyterlab-reactive

Notes for anyone changing the code, people and coding assistants alike.

## Commands

| What                            | Command                           |
| ------------------------------- | --------------------------------- |
| Install                         | `npm install`                     |
| Build                           | `npm run build` (tsc to `lib/`)   |
| Tests (examples and properties) | `npm test`                        |
| Format / check                  | `npm run format` / `npm run lint` |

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

## Rules the code follows

- One graph: plans, previews, stale marks and the view all come from it. Never compute one of them
  another way.
- Only cells that have run since the kernel started run again as dependents; cells that never ran,
  effectful cells and blocked cells wait for the user (they show as stale).
- The front end never runs code in the kernel to learn facts.
- No code from jupyterlab-ripple. Code from jupyterlite-purescript-kernel and jupyterlab-mobile (same
  author, BSD-3) may move here.

## Properties

`test/properties.test.mjs` is the specification in executable form: a cell that is not stale shows what a
fresh run would; after a run the cell and what it needs are up to date; in a notebook of pure cells, one
edit and one run bring everything up to date; runs follow dependencies; previews count exactly; reports
only leave cells out, and only cells whose inputs did not change. When changing `plan.ts` or `state.ts`,
check that a deliberately broken version fails at least one property.

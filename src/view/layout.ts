// Where the side panel draws each cell (no JupyterLab here, unit-tested). From
// jupyterlite-purescript-kernel's dependency view (src/reactive/view.ts, BSD-3, same author).
//
// Rows for drawing the graph top-down in a narrow panel: cells that are connected form a group, groups
// are stacked in page order. Within a group a cell goes one row below the lowest of the cells above it on
// the page that it depends on; within a row, page order. Edges to cells further down the page (allowed by
// the naming rule unique) do not push a cell down, so cycles still get a place.
import type { Edge } from '../graph/index.js';

export interface Place {
  id: string;
  /** the row (0: nothing above it that it depends on) and the column within the row */
  layer: number;
  column: number;
}

export function layout(order: string[], edges: Edge[]): Place[] {
  const position = new Map(order.map((id, i) => [id, i]));
  const group = new Map<string, number>();
  let groups = 0;
  const neighbours = new Map<string, string[]>();
  for (const e of edges) {
    if (!position.has(e.from) || !position.has(e.to)) continue;
    neighbours.set(e.from, [...(neighbours.get(e.from) ?? []), e.to]);
    neighbours.set(e.to, [...(neighbours.get(e.to) ?? []), e.from]);
  }
  for (const id of order) {
    if (group.has(id)) continue;
    const queue = [id];
    group.set(id, groups);
    while (queue.length)
      for (const other of neighbours.get(queue.shift()!) ?? [])
        if (!group.has(other)) {
          group.set(other, groups);
          queue.push(other);
        }
    groups++;
  }
  const row = new Map<string, number>();
  order.forEach((id, i) => {
    let r = 0;
    for (const e of edges)
      if (e.to === id && (position.get(e.from) ?? Infinity) < i) r = Math.max(r, (row.get(e.from) ?? 0) + 1);
    row.set(id, r);
  });
  const offset: number[] = [];
  let next = 0;
  for (let g = 0; g < groups; g++) {
    offset[g] = next;
    next += Math.max(0, ...order.filter(id => group.get(id) === g).map(id => row.get(id)!)) + 1;
  }
  const columns = new Map<number, number>();
  return order.map(id => {
    const layer = offset[group.get(id)!] + row.get(id)!;
    const column = columns.get(layer) ?? 0;
    columns.set(layer, column + 1);
    return { id, layer, column };
  });
}

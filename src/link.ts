// The comm to the kernel (PROTOCOL.md): opened when a notebook's kernel is ready, again after a restart.
import type { Kernel, KernelMessage } from '@jupyterlab/services';
import type { CellFacts, Edge, NamingRule } from './graph/index.js';

export const TARGET = 'jupyterlab_reactive';
export const VERSION = 1;

export interface Hello {
  type: 'hello';
  version: number;
  language?: string;
  supplies: 'facts' | 'graph';
  names?: NamingRule;
  analyses?: 'source' | 'run';
  effects?: boolean;
  handles?: boolean;
  markdown?: boolean;
  reports?: boolean;
  /** the mode the kernel suggests for a notebook that has none yet */
  mode?: 'off' | 'mark' | 'run';
}

export type KernelMsg =
  | Hello
  | { type: 'facts'; cells: CellFacts[] }
  | {
      type: 'graph';
      nodes: { id: string; effectful?: boolean; error?: string | null }[];
      edges: Edge[];
      problems?: { cell: string; message: string }[];
    }
  | { type: 'report'; cell: string; changed: string[] }
  | { type: 'mode'; mode: 'off' | 'mark' | 'run' }
  | { type: 'forget' }
  | { type: 'unsupported'; versions: number[] };

export interface CellSource {
  id: string;
  kind: 'code' | 'markdown';
  source?: string;
  expressions?: string[];
}

export class Link {
  private comm: Kernel.IComm | null = null;
  private closed = false;

  constructor(
    kernel: Kernel.IKernelConnection,
    cells: CellSource[],
    private onMessage: (m: KernelMsg) => void,
    private onClose: () => void
  ) {
    try {
      this.comm = kernel.createComm(TARGET);
      this.comm.onMsg = (msg: KernelMessage.ICommMsgMsg) => this.onMessage(msg.content.data as unknown as KernelMsg);
      this.comm.onClose = () => {
        this.closed = true;
        this.comm = null;
        this.onClose();
      };
      this.comm.open({ type: 'open', version: VERSION, cells } as never);
    } catch {
      // no comms in this kernel connection
      this.closed = true;
      this.comm = null;
      queueMicrotask(() => this.onClose());
    }
  }

  get open(): boolean {
    return !!this.comm && !this.closed;
  }

  send(data: Record<string, unknown>): void {
    if (this.open) this.comm!.send(data as never);
  }

  dispose(): void {
    if (this.open) this.comm!.close();
    this.comm = null;
    this.closed = true;
  }
}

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
  private registered = false;
  private onOpen = (comm: Kernel.IComm, msg: KernelMessage.ICommOpenMsg) => this.adopt(comm, msg);

  constructor(
    private kernel: Kernel.IKernelConnection,
    cells: CellSource[],
    private onMessage: (m: KernelMsg) => void,
    private onClose: () => void,
    /** the kernel opened the comm itself (a bolt-on loaded later): send it the cells */
    private onAdopt: () => void = () => undefined
  ) {
    try {
      // A bolt-on loaded after this notebook opened opens the comm from the kernel (PROTOCOL.md).
      kernel.registerCommTarget(TARGET, this.onOpen);
      this.registered = true;
    } catch {
      // no comm targets in this kernel connection
    }
    try {
      this.use(kernel.createComm(TARGET));
      this.comm!.open({ type: 'open', version: VERSION, cells } as never);
    } catch {
      // no comms in this kernel connection
      this.closed = true;
      this.comm = null;
      queueMicrotask(() => this.onClose());
    }
  }

  private use(comm: Kernel.IComm): void {
    this.comm = comm;
    this.closed = false;
    comm.onMsg = (msg: KernelMessage.ICommMsgMsg) => {
      if (this.comm === comm) this.onMessage(msg.content.data as unknown as KernelMsg);
    };
    comm.onClose = () => {
      if (this.comm !== comm) return;
      this.closed = true;
      this.comm = null;
      this.onClose();
    };
  }

  private adopt(comm: Kernel.IComm, msg: KernelMessage.ICommOpenMsg): void {
    const old = this.comm;
    this.use(comm);
    if (old && old !== comm) {
      try {
        old.close();
      } catch {
        // already closed
      }
    }
    this.onMessage(msg.content.data as unknown as KernelMsg);
    this.onAdopt();
  }

  get open(): boolean {
    return !!this.comm && !this.closed;
  }

  send(data: Record<string, unknown>): void {
    if (this.open) this.comm!.send(data as never);
  }

  dispose(): void {
    try {
      if (this.open) this.comm!.close();
    } catch {
      // closed already (a restarted kernel's comms are gone): nothing to close
    }
    this.comm = null;
    this.closed = true;
    if (this.registered && !this.kernel.isDisposed) {
      try {
        // the same callback, or JupyterLab keeps the target
        this.kernel.removeCommTarget(TARGET, this.onOpen);
      } catch {
        // gone with the kernel
      }
    }
  }
}

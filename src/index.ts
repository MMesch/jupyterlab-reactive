// jupyterlab-reactive: reactive notebooks for any kernel that reports what its cells define and use.
import type { JupyterFrontEnd, JupyterFrontEndPlugin } from '@jupyterlab/application';
import { ICommandPalette, ToolbarButton } from '@jupyterlab/apputils';
import { INotebookTracker, type NotebookPanel } from '@jupyterlab/notebook';
import { Token } from '@lumino/coreutils';
import { ReactiveNotebook } from './notebook.js';
import { render, setView, viewOn } from './view/cells.js';
import { GraphPanel } from './view/panel.js';

export { ReactiveNotebook } from './notebook.js';
export * from './graph/index.js';

/** For other extensions (jupyterlab-mobile shows the previews on its Run button). */
export interface IReactive {
  /** the reactive state of a notebook, if any */
  get(panel: NotebookPanel): ReactiveNotebook | undefined;
}
export const IReactive = new Token<IReactive>('jupyterlab-reactive:IReactive');

const MODES = ['off', 'mark', 'run'] as const;
const LABEL = { off: 'Reactive: off', mark: 'Reactive: mark', run: 'Reactive: run' };

const plugin: JupyterFrontEndPlugin<IReactive> = {
  id: 'jupyterlab-reactive:plugin',
  description: 'Runs what a cell needs first and what depends on it after, from what the kernel reports',
  autoStart: true,
  requires: [INotebookTracker],
  optional: [ICommandPalette],
  provides: IReactive,
  activate: (app: JupyterFrontEnd, tracker: INotebookTracker, palette: ICommandPalette | null): IReactive => {
    const notebooks = new WeakMap<NotebookPanel, ReactiveNotebook>();
    const panel = new GraphPanel();
    const current = () => (tracker.currentWidget ? notebooks.get(tracker.currentWidget) : undefined);

    tracker.widgetAdded.connect((_, nbPanel) => {
      const nb = new ReactiveNotebook(nbPanel);
      notebooks.set(nbPanel, nb);
      const button = new ToolbarButton({
        className: 'jp-reactive-toolbar',
        label: LABEL[nb.settings.mode],
        tooltip: 'Reactive mode: off, mark (dependents marked stale) or run (pure dependents run again)',
        onClick: () => {
          const s = nb.settings;
          nb.settings = { ...s, mode: MODES[(MODES.indexOf(s.mode) + 1) % MODES.length] };
        }
      });
      nbPanel.toolbar.insertItem(10, 'reactive', button);
      nb.changed.connect(() => {
        button.node.hidden = nb.status === 'none';
        const b = button.node.querySelector('.jp-ToolbarButtonComponent-label');
        if (b) b.textContent = LABEL[nb.settings.mode];
        render(nb);
        if (tracker.currentWidget === nbPanel) panel.update();
      });
      nbPanel.content.activeCellChanged.connect(() => {
        render(nb);
        if (tracker.currentWidget === nbPanel) panel.update();
      });
    });
    tracker.currentChanged.connect(() => panel.showNotebook(current() ?? null));

    app.commands.addCommand('reactive:toggle-view', {
      label: 'Show Cell Dependencies',
      caption: 'Under each cell, what it uses and what uses it; the cell graph in the side panel',
      isToggled: () => !!current() && viewOn(current()!),
      isEnabled: () => !!current(),
      execute: () => {
        const nb = current();
        if (!nb) return;
        const on = !viewOn(nb);
        setView(nb, on);
        if (on) {
          if (!panel.isAttached) app.shell.add(panel, 'right', { rank: 900 });
          app.shell.activateById(panel.id);
        }
        panel.showNotebook(nb);
      }
    });
    app.commands.addCommand('reactive:cycle-mode', {
      label: 'Reactive Mode: Off, Mark or Run',
      isEnabled: () => !!current(),
      execute: () => {
        const nb = current();
        if (!nb) return;
        const s = nb.settings;
        nb.settings = { ...s, mode: MODES[(MODES.indexOf(s.mode) + 1) % MODES.length] };
      }
    });
    app.commands.addCommand('reactive:prerequisites', {
      label: 'Reactive: Run What a Cell Needs Automatically',
      isToggled: () => current()?.settings.prerequisites === 'auto',
      isEnabled: () => !!current(),
      execute: () => {
        const nb = current();
        if (!nb) return;
        const s = nb.settings;
        nb.settings = { ...s, prerequisites: s.prerequisites === 'auto' ? 'offer' : 'auto' };
      }
    });
    if (palette)
      for (const command of ['reactive:toggle-view', 'reactive:cycle-mode', 'reactive:prerequisites'])
        palette.addItem({ command, category: 'Notebook Operations' });

    const api: IReactive = { get: p => notebooks.get(p) };
    // read access for end-to-end tests and debugging in the browser console
    (globalThis as { jupyterlabReactive?: IReactive }).jupyterlabReactive = api;
    return api;
  }
};

export default [plugin];

// jupyterlab-reactive: reactive notebooks for any kernel that reports what its cells define and use.
import type { JupyterFrontEnd, JupyterFrontEndPlugin } from '@jupyterlab/application';
import { CommandToolbarButton, ICommandPalette, ToolbarButton } from '@jupyterlab/apputils';
import { INotebookTracker, type NotebookPanel } from '@jupyterlab/notebook';
import { Token } from '@lumino/coreutils';
import { ReactiveNotebook } from './notebook.js';
import { render, select, setView, viewOn } from './view/cells.js';
import { GraphPanel } from './view/panel.js';

export { ReactiveNotebook } from './notebook.js';
export * from './graph/index.js';

/** For other extensions and tests (also on globalThis.jupyterlabReactive). */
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
    const current = () => (tracker.currentWidget ? notebooks.get(tracker.currentWidget) : undefined);
    const panel = new GraphPanel({
      back: nb => {
        panel.close();
        app.shell.activateById(nb.panel.id);
      },
      go: (nb, id) => {
        if (panel.fullScreen) {
          panel.close();
          app.shell.activateById(nb.panel.id);
        }
        select(nb, id);
      }
    });
    /** A phone-sized screen: the graph opens full screen, with a way back, instead of in the side panel. */
    const narrow = () => window.matchMedia('(max-width: 760px)').matches;
    const openGraph = (nb: ReactiveNotebook) => {
      const full = narrow();
      if (panel.isAttached && panel.fullScreen !== full) panel.close();
      panel.fullScreen = full;
      if (!panel.isAttached) app.shell.add(panel, full ? 'main' : 'right', { rank: 900 });
      app.shell.activateById(panel.id);
      panel.showNotebook(nb);
      panel.focusOn(nb.panel.content.activeCell?.model.id ?? panel.focused);
    };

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
      const graphButton = new ToolbarButton({
        className: 'jp-reactive-toolbar-graph',
        label: 'Graph',
        tooltip: 'The cell graph: what each cell needs and what needs it',
        onClick: () => openGraph(nb)
      });
      nbPanel.toolbar.insertItem(11, 'reactive-graph', graphButton);
      // the line under each cell (what it uses, what uses it): a toggle, also on phones (in More there)
      const linesButton = new CommandToolbarButton({
        commands: app.commands,
        id: 'reactive:toggle-view',
        label: 'Dependencies'
      });
      linesButton.addClass('jp-reactive-toolbar-lines');
      nbPanel.toolbar.insertItem(12, 'reactive-lines', linesButton);
      linesButton.node.hidden = true;
      graphButton.node.hidden = true;
      button.node.hidden = true;
      nb.changed.connect(() => {
        button.node.hidden = nb.status === 'none';
        graphButton.node.hidden = nb.status === 'none';
        linesButton.node.hidden = nb.status === 'none';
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
    // The graph follows the current notebook (not while it's full screen: the graph is then the
    // current widget, and the notebook it shows stays until Back).
    tracker.currentChanged.connect(() => {
      if (!panel.fullScreen || !panel.isAttached) panel.showNotebook(current() ?? null);
    });

    app.commands.addCommand('reactive:toggle-view', {
      label: 'Show Cell Dependencies',
      caption: 'Under each cell, what it uses and what uses it (the graph is Open the Cell Graph)',
      isToggled: () => !!current() && viewOn(current()!),
      isEnabled: () => !!current(),
      execute: () => {
        const nb = current();
        if (!nb) return;
        setView(nb, !viewOn(nb));
        panel.showNotebook(nb);
        app.commands.notifyCommandChanged('reactive:toggle-view');
      }
    });
    app.commands.addCommand('reactive:graph', {
      label: 'Open the Cell Graph',
      caption: 'What each cell needs and what needs it; full screen on a phone',
      isEnabled: () => !!current() && current()!.status !== 'none',
      execute: () => {
        const nb = current();
        if (nb) openGraph(nb);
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
      for (const command of ['reactive:graph', 'reactive:toggle-view', 'reactive:cycle-mode', 'reactive:prerequisites'])
        palette.addItem({ command, category: 'Notebook Operations' });

    const api: IReactive = { get: p => notebooks.get(p) };
    // read access for end-to-end tests and debugging in the browser console
    (globalThis as { jupyterlabReactive?: IReactive }).jupyterlabReactive = api;
    return api;
  }
};

export default [plugin];

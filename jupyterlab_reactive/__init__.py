"""jupyterlab-reactive: the JupyterLab extension, and the Python analyser
for ipykernel (`%load_ext jupyterlab_reactive`)."""

from .analyser import load_ipython_extension, unload_ipython_extension

__all__ = ["load_ipython_extension", "unload_ipython_extension"]


def _jupyter_labextension_paths():
    return [{"src": "labextension", "dest": "jupyterlab-reactive"}]

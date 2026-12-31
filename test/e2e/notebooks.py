"""The test notebooks: python3 notebooks.py OUT_DIR"""
import json, os, sys

def notebook(kernel, language, cells):
    return {
        "nbformat": 4, "nbformat_minor": 5,
        "metadata": {"kernelspec": {"name": kernel, "display_name": kernel, "language": language}},
        "cells": [{"cell_type": "code", "id": f"c{i + 1}", "metadata": {}, "execution_count": None,
                   "outputs": [], "source": src} for i, src in enumerate(cells)],
    }

NOTEBOOKS = {
    "xeus.ipynb": notebook("xpython", "python", [
        "%load_ext jupyterlab_reactive",
        "x = 1",
        "y = x * 10",
        "print('y is', y)",
    ]),
    "quiri.ipynb": notebook("quiri", "quiri", [
        "x := 2",
        "y := x * 10",
        "z := y + 1",
        "print (show z)",
        "w := 5",
    ]),
    "purescript.ipynb": notebook("purescript", "purescript", [
        "import Prelude\nimport Effect.Ref as Ref",
        "x = 2",
        "y = x * 10",
        "counter <- Ref.new 0",
        "tick = Ref.modify_ (_ + y) counter",
        "tick",
        "Ref.read counter",
    ]),
}

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
for name, nb in NOTEBOOKS.items():
    with open(os.path.join(out, name), "w") as f:
        json.dump(nb, f, indent=1)

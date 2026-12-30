"""Facts from the Python analyser (no kernel needed):
python3 -m unittest discover -s test/python"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from jupyterlab_reactive.analyser import facts  # noqa: E402


def f(src, **kw):
    return facts("c", src, **kw)


class Facts(unittest.TestCase):
    def check(self, src, defines=None, uses=None, effectful=None, handles=None, is_global=None, error=False):
        r = f(src)
        if defines is not None:
            self.assertEqual(r["defines"], defines, src)
        if uses is not None:
            self.assertEqual(sorted(r["uses"]), sorted(uses), src)
        if effectful is not None:
            self.assertEqual(r["effectful"], effectful, src)
        if handles is not None:
            self.assertEqual(r["handles"], handles, src)
        if is_global is not None:
            self.assertEqual(r["global"], is_global, src)
        self.assertEqual(r["error"] is not None, error, src)

    def test_assignments(self):
        self.check("x = 1", defines=["x"], uses=[], effectful=False)
        self.check("y = x + 1", defines=["y"], uses=["x"], effectful=False)
        self.check("a, (b, *c) = t", defines=["a", "b", "c"], uses=["t"])
        self.check("x = x + 1", defines=["x"], uses=["x"])
        self.check("a += 1", defines=["a"], uses=["a"], effectful=False)
        self.check("n: int = m", defines=["n"], uses=["m"])
        self.check("if (k := g()) > 0:\n    pass", defines=["k"], uses=["g"])

    def test_order_within_a_cell(self):
        self.check("x = 1\ny = x", defines=["x", "y"], uses=[])
        self.check("y = x\nx = 1", defines=["y", "x"], uses=["x"])

    def test_definitions_and_imports(self):
        self.check("def f(a):\n    return a * k", defines=["f"], uses=["k"], effectful=False)
        self.check("class C(Base):\n    z = w", defines=["C"], uses=["Base", "w"])
        self.check("import numpy as np\nimport os.path", defines=["np", "os"], effectful=False)
        self.check("from math import pi as PI, tau", defines=["PI", "tau"])
        self.check("squares = [i * i for i in xs]", defines=["squares"], uses=["xs"])
        self.check("g = lambda v: v + off", defines=["g"], uses=["off"])

    def test_loops_and_with(self):
        self.check("for i in range(n):\n    t = i", defines=["i", "t"], uses=["n"])
        self.check("with open(p) as fh:\n    data = fh.read()", defines=["fh", "data"], uses=["p"], effectful=True)

    def test_changed_in_place(self):
        self.check("xs.append(4)", defines=["xs"], uses=["xs"], effectful=True, handles=["xs"])
        self.check("df['a'] = z", defines=["df"], uses=["df", "z"], effectful=True, handles=["df"])
        self.check("obj.size = 3", defines=["obj"], handles=["obj"], effectful=True)
        self.check("lst = []\nlst.append(1)", defines=["lst"], effectful=False, handles=[])
        self.check("del cache[k]", effectful=True)

    def test_effects(self):
        for src in ["print(x)", "plt.show()", "random.random()", "time.sleep(1)", "open('f')",
                    "df.to_csv('f.csv')", "global g", "os.listdir('.')"]:
            self.check(src, effectful=True)
        for src in ["m = np.mean(xs)", "s = sorted(v)", "r = math.sqrt(2)", "df2 = df.groupby('a').sum()"]:
            self.check(src, effectful=False)

    def test_global(self):
        self.check("from math import *", is_global=True)
        self.check("import math", is_global=False)

    def test_magics(self):
        try:
            from IPython.core.inputtransformer2 import TransformerManager
        except ImportError:
            self.skipTest("IPython not installed")
        t = TransformerManager().transform_cell
        r = facts("c", "%matplotlib inline\nx = 1", transform=t)
        self.assertTrue(r["global"])
        self.assertTrue(r["effectful"])
        self.assertEqual(r["defines"], ["x"])
        r = facts("c", "!ls\ny = 2", transform=t)
        self.assertTrue(r["effectful"])
        self.assertFalse(r["global"])
        self.assertEqual(r["defines"], ["y"])

    def test_errors(self):
        r = f("x = (")
        self.assertIsNotNone(r["error"])
        self.assertTrue(r["effectful"])
        self.assertEqual(r["defines"], [])

    def test_builtins_are_not_uses(self):
        self.check("n = len(xs) + sum(ys)", uses=["xs", "ys"])


if __name__ == "__main__":
    unittest.main()

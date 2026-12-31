"""The Python analyser: a bolt-on for ipykernel that answers the cell graph
protocol (PROTOCOL.md) with facts.

    %load_ext jupyterlab_reactive

or, for every kernel, `c.InteractiveShellApp.extensions = ["jupyterlab_reactive"]`
in an IPython profile.

Facts come from the source (`analyses: "source"`), after IPython's own
transforms, so magics are understood. Python's naming rule is `last`.

- `defines`: names bound at the top level (assignments, `def`, `class`,
  imports, `for` / `with` targets, `:=`), and names changed in place
  (`x.append(1)`, `x[0] = 1`, `x.a = 1`, `x += 1`): the cell makes a new
  version of them.
- `uses`: free names, also inside functions and classes defined in the cell.
- `handles`: names changed in place that the cell did not create itself:
  a shared mutable thing.
- `effectful`: when in doubt, yes: changing a name in place, printing or
  displaying, files, the network, randomness, time, the shell, other
  magics, `global` / `nonlocal` / `del`. A cell of assignments, definitions,
  imports and plain calculations is pure.
- `global`: `from m import *`, and magics that change the interpreter
  without naming what (`%matplotlib`, `%load_ext`, `%run`, `%config`, ...).
- `error`: the cell does not parse.

It follows names, not objects: a function that changes an object it was
given is not seen as changing it.
"""

from __future__ import annotations

import ast
import builtins

TARGET = "jupyterlab_reactive"
VERSION = 1

HELLO = {
    "type": "hello",
    "version": VERSION,
    "language": "python",
    "supplies": "facts",
    "names": "last",
    "analyses": "source",
    "effects": True,
    "handles": True,
    "markdown": False,
    "reports": False,
}

_BUILTINS = set(dir(builtins)) | {"get_ipython", "display", "In", "Out", "exit", "quit"}

# Methods that change their object in place.
_MUTATORS = {
    "append", "extend", "insert", "pop", "remove", "clear", "sort", "reverse",
    "update", "setdefault", "popitem", "add", "discard", "difference_update",
    "intersection_update", "symmetric_difference_update", "fill", "resize",
    "put", "itemset", "setflags", "seek", "truncate",
}

# Calls that do something besides computing a value.
_EFFECT_CALLS = {
    "print", "display", "input", "open", "exec", "eval", "setattr", "delattr",
    "breakpoint", "help", "exit", "quit",
}
_EFFECT_METHODS = {
    "show", "savefig", "write", "writelines", "send", "sendall", "flush",
    "to_csv", "to_parquet", "to_excel", "to_json", "to_sql", "to_pickle",
    "save", "savez", "savetxt", "dump", "close", "mkdir", "unlink", "rename",
    "seed", "sleep", "request", "get", "post", "put", "delete", "download",
}
_EFFECT_MODULES = {
    "os", "sys", "subprocess", "shutil", "random", "time", "socket", "requests",
    "urllib", "http", "logging", "pathlib", "tempfile", "secrets", "uuid", "threading",
    "multiprocessing", "asyncio", "webbrowser", "pickle", "sqlite3",
}
# Magics that change the interpreter without naming what.
_GLOBAL_MAGICS = {
    "matplotlib", "load_ext", "reload_ext", "unload_ext", "run", "config",
    "env", "cd", "autoreload", "aimport", "precision", "pylab", "xmode",
    "sx", "alias", "load", "pip", "conda", "mamba",
}


def _targets(node, out):
    if isinstance(node, ast.Name):
        out.append(node.id)
    elif isinstance(node, (ast.Tuple, ast.List)):
        for e in node.elts:
            _targets(e, out)
    elif isinstance(node, ast.Starred):
        _targets(node.value, out)


def _base(node):
    while isinstance(node, (ast.Attribute, ast.Subscript, ast.Starred)):
        node = node.value
    return node.id if isinstance(node, ast.Name) else None


def _call_name(func):
    """`print` → ("", "print"); `plt.show` → ("plt", "show"); `a.b.c` → ("a", "c")."""
    if isinstance(func, ast.Name):
        return "", func.id
    if isinstance(func, ast.Attribute):
        return _base(func.value) or "", func.attr
    return "", ""


def _magic(call):
    """`get_ipython().run_line_magic('matplotlib', 'inline')` → "matplotlib";
    `get_ipython().system(...)` → "!"."""
    f = call.func
    if not (isinstance(f, ast.Attribute) and isinstance(f.value, ast.Call)):
        return None
    inner = f.value.func
    if not (isinstance(inner, ast.Name) and inner.id == "get_ipython"):
        return None
    if f.attr in ("run_line_magic", "run_cell_magic", "magic"):
        if call.args and isinstance(call.args[0], ast.Constant) and isinstance(call.args[0].value, str):
            return call.args[0].value.split()[0] if call.args[0].value else ""
        return ""
    if f.attr in ("system", "getoutput"):
        return "!"
    return f.attr


class _Local(ast.NodeVisitor):
    """Names bound and loaded anywhere inside a function or class body."""

    def __init__(self):
        self.loads, self.stores = set(), set()

    def visit_Name(self, node):
        (self.loads if isinstance(node.ctx, ast.Load) else self.stores).add(node.id)

    def visit_arg(self, node):
        self.stores.add(node.arg)

    def visit_FunctionDef(self, node):
        self.stores.add(node.name)
        self.generic_visit(node)

    visit_AsyncFunctionDef = visit_ClassDef = visit_FunctionDef

    def visit_Import(self, node):
        for a in node.names:
            self.stores.add((a.asname or a.name).split(".")[0])

    visit_ImportFrom = visit_Import


class _Cell(ast.NodeVisitor):
    def __init__(self):
        self.defines: list[str] = []
        self.uses: list[str] = []
        self.changed: list[str] = []  # changed in place
        self.created: set[str] = set()  # bound by assignment etc. in this cell
        self.effectful = False
        self.is_global = False

    # --- helpers
    def _define(self, name, created=True):
        if name not in self.defines:
            self.defines.append(name)
        if created:
            self.created.add(name)

    def _use(self, name):
        if name not in _BUILTINS and name not in self.defines and name not in self.uses:
            self.uses.append(name)

    def _change(self, name):
        """`name` changed in place: used, a new version defined, and a handle
        if this cell did not create it."""
        self._use(name)
        if name not in self.created:
            # an object made elsewhere: running the cell again changes it again
            if name not in self.changed:
                self.changed.append(name)
            self.effectful = True
        self._define(name, created=False)

    def _bind(self, target):
        names = []
        _targets(target, names)
        if names:
            for n in names:
                self._define(n)
            return
        # x.a = ..., x[i] = ...: changes x
        for child in ast.iter_child_nodes(target):
            if not isinstance(child, ast.expr_context) and child is not getattr(target, "value", None):
                self.visit(child)
        base = _base(target)
        if base:
            self._change(base)

    def _body(self, node):
        inner = _Local()
        if hasattr(node, "args"):
            a = node.args
            for arg in a.posonlyargs + a.args + a.kwonlyargs + [x for x in (a.vararg, a.kwarg) if x]:
                inner.stores.add(arg.arg)
        body = node.body if isinstance(node.body, list) else [node.body]
        for s in body:
            inner.visit(s)
        for n in sorted(inner.loads - inner.stores):
            self._use(n)

    # --- statements
    def visit_Assign(self, node):
        self.visit(node.value)
        for t in node.targets:
            self._bind(t)

    def visit_AnnAssign(self, node):
        if node.value is not None:
            self.visit(node.value)
            self._bind(node.target)

    def visit_AugAssign(self, node):
        self.visit(node.value)
        base = _base(node.target)
        if isinstance(node.target, ast.Name):
            # x += 1 rebinds x from its old value
            self._use(node.target.id)
            self._define(node.target.id)
        elif base:
            self._change(base)

    def visit_Delete(self, node):
        self.effectful = True
        for t in node.targets:
            base = _base(t)
            if base:
                self._use(base)
                self._define(base, created=False)

    def visit_Import(self, node):
        for a in node.names:
            self._define((a.asname or a.name).split(".")[0])

    def visit_ImportFrom(self, node):
        for a in node.names:
            if a.name == "*":
                self.is_global = True
            else:
                self._define(a.asname or a.name)

    def visit_For(self, node):
        self.visit(node.iter)
        self._bind(node.target)
        for s in node.body + node.orelse:
            self.visit(s)

    visit_AsyncFor = visit_For

    def visit_With(self, node):
        for item in node.items:
            self.visit(item.context_expr)
            if item.optional_vars is not None:
                self._bind(item.optional_vars)
        for s in node.body:
            self.visit(s)

    visit_AsyncWith = visit_With

    def visit_FunctionDef(self, node):
        for d in node.decorator_list:
            self.visit(d)
        a = node.args
        for d in a.defaults + [d for d in a.kw_defaults if d is not None]:
            self.visit(d)
        self._body(node)
        self._define(node.name)

    visit_AsyncFunctionDef = visit_FunctionDef

    def visit_ClassDef(self, node):
        for e in node.bases + [k.value for k in node.keywords] + node.decorator_list:
            self.visit(e)
        self._body(node)
        self._define(node.name)

    def visit_Lambda(self, node):
        self._body(node)

    def _comprehension(self, node):
        inner = _Local()
        inner.visit(node)
        for n in sorted(inner.loads - inner.stores):
            self._use(n)

    visit_ListComp = visit_SetComp = visit_DictComp = visit_GeneratorExp = _comprehension

    def visit_Global(self, node):
        self.effectful = True

    visit_Nonlocal = visit_Global

    # --- expressions
    def visit_Name(self, node):
        if isinstance(node.ctx, ast.Load):
            self._use(node.id)
        else:
            self._define(node.id)

    def visit_NamedExpr(self, node):
        self.visit(node.value)
        self._define(node.target.id)

    def visit_Call(self, node):
        magic = _magic(node)
        if magic is not None:
            self.effectful = True
            if magic in _GLOBAL_MAGICS:
                self.is_global = True
            for a in node.args[1:]:
                self.visit(a)
            return
        base, name = _call_name(node.func)
        if isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Name):
            if name in _MUTATORS:
                self._change(node.func.value.id)
        if not base and name in _EFFECT_CALLS:
            self.effectful = True
        elif base and (name in _EFFECT_METHODS or base in _EFFECT_MODULES):
            self.effectful = True
        self.generic_visit(node)


def facts(cell_id: str, source: str, transform=None) -> dict:
    """The facts about one cell (PROTOCOL.md, `facts`). `transform` turns
    IPython syntax (magics, `!`) into Python first."""
    out = {"id": cell_id, "defines": [], "uses": [], "effectful": False,
           "handles": [], "global": False, "error": None}
    try:
        code = transform(source) if transform else source
        tree = ast.parse(code)
    except SyntaxError as e:
        out["error"] = f"line {e.lineno}: {e.msg}" if e.lineno else str(e.msg)
        out["effectful"] = True
        return out
    except Exception as e:  # a transform that failed
        out["error"] = str(e)
        out["effectful"] = True
        return out
    v = _Cell()
    for stmt in tree.body:
        v.visit(stmt)
    out["defines"] = v.defines
    out["uses"] = v.uses
    out["handles"] = [n for n in v.changed if n not in v.created]
    out["effectful"] = v.effectful
    out["global"] = v.is_global
    return out


# ---------------------------------------------------------------- the bolt-on


class Analyser:
    """Answers the front end over the comm `jupyterlab_reactive`."""

    def __init__(self, shell):
        self.shell = shell
        self.comm = None
        self._sent: dict[str, str] = {}  # cell id → source its facts were sent for
        self._transform = getattr(shell, "transform_cell", None)

    def register(self, open_now: bool) -> None:
        manager = _comm_manager(self.shell)
        if manager is not None:
            manager.register_target(TARGET, self._on_open)
        if open_now:
            # Loaded in a cell: the front end's `open` was refused before this
            # existed. Open the comm from here (PROTOCOL.md, Transport).
            try:
                self._adopt(_create_comm(TARGET, HELLO))
            except Exception:
                pass

    def _on_open(self, comm, msg):
        data = (msg.get("content") or {}).get("data") or {}
        if int(data.get("version") or 0) < VERSION:
            comm.send({"type": "unsupported", "versions": [VERSION]})
            comm.close()
            return
        self._adopt(comm)
        self.send(HELLO)
        self._cells(data.get("cells") or [])

    def _adopt(self, comm):
        old, self.comm = self.comm, comm
        self._sent.clear()
        comm.on_msg(self._on_msg)

        def closed(_msg, comm=comm):
            if self.comm is comm:
                self.comm = None

        comm.on_close(closed)
        if old is not None and old is not comm:
            try:
                old.close()
            except Exception:
                pass

    def _on_msg(self, msg):
        data = (msg.get("content") or {}).get("data") or {}
        if data.get("type") == "cells":
            self._cells(data.get("cells") or [])
        # "ran": facts come from the source, nothing changes.

    def _cells(self, cells):
        out = []
        seen = set()
        for c in cells:
            if c.get("kind", "code") != "code":
                continue
            cid, src = str(c.get("id", "")), c.get("source") or ""
            seen.add(cid)
            if self._sent.get(cid) == src:
                continue
            self._sent[cid] = src
            out.append(facts(cid, src, self._transform))
        for cid in list(self._sent):
            if cid not in seen:
                del self._sent[cid]
        if out:
            self.send({"type": "facts", "cells": out})

    def send(self, data):
        if self.comm is not None:
            try:
                self.comm.send(data)
            except Exception:
                self.comm = None


def _comm_manager(shell):
    try:
        from comm import get_comm_manager

        return get_comm_manager()
    except Exception:
        return getattr(getattr(shell, "kernel", None), "comm_manager", None)


def _create_comm(target, data):
    try:
        from comm import create_comm

        return create_comm(target_name=target, data=data)
    except ImportError:
        from ipykernel.comm import Comm

        return Comm(target_name=target, data=data)


_instance: Analyser | None = None


def load_ipython_extension(ip):
    global _instance
    if _instance is not None:
        return
    parent = getattr(ip, "parent_header", None)
    # ipykernel tells a cell (open the comm now) from startup (the front end opens it). xeus-python's
    # shell has no parent_header: open it now, which is also the only way there, since xeus-python
    # can't take a comm the front end opens to a Python target (PROTOCOL.md, Transport).
    if parent is None:
        in_a_cell = True
    else:
        in_a_cell = ((parent or {}).get("header") or {}).get("msg_type") == "execute_request"
    _instance = Analyser(ip)
    _instance.register(open_now=in_a_cell)


def unload_ipython_extension(ip):
    global _instance
    if _instance is not None and _instance.comm is not None:
        try:
            _instance.comm.close()
        except Exception:
            pass
    _instance = None

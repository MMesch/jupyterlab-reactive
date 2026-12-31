"""The analyser in a real ipykernel, over the comm (needs ipykernel and
jupyter_client): python3 -m unittest discover -s test/python"""
import os
import queue
import time
import unittest
import uuid

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

try:
    from jupyter_client.manager import start_new_kernel
except ImportError:  # pragma: no cover
    start_new_kernel = None


@unittest.skipIf(start_new_kernel is None, "jupyter_client not installed")
class Kernel(unittest.TestCase):
    # xeus-python can't take a comm the front end opens to a Python target (its comm module fails
    # with a pybind11 error), so there the kernel opens it (test_loaded_in_a_cell_opens_the_comm_itself)
    xeus = os.environ.get("REACTIVE_KERNEL", "python3").startswith("xpython")

    def setUp(self):
        env = dict(os.environ, PYTHONPATH=ROOT + os.pathsep + os.environ.get("PYTHONPATH", ""))
        # REACTIVE_KERNEL=xpython runs these against xeus-python (its kernelspec on JUPYTER_PATH)
        self.km, self.kc = start_new_kernel(kernel_name=os.environ.get("REACTIVE_KERNEL", "python3"), env=env)

    def tearDown(self):
        self.kc.stop_channels()
        self.km.shutdown_kernel(now=True)

    def comm_msgs(self, timeout=5, until=None):
        out, end = [], time.time() + timeout
        while time.time() < end:
            try:
                m = self.kc.iopub_channel.get_msg(timeout=0.2)
            except queue.Empty:
                continue
            if m["msg_type"] in ("comm_open", "comm_msg", "comm_close"):
                out.append(m)
                if until and until(out):
                    break
        return out

    def send_shell(self, msg_type, content):
        msg = self.kc.session.msg(msg_type, content)
        self.kc.shell_channel.send(msg)

    def test_front_end_opens_the_comm(self):
        if self.xeus:
            self.skipTest("xeus-python can't take a comm opened by the front end")
        self.kc.execute("%load_ext jupyterlab_reactive", reply=True)
        self.comm_msgs(1)  # the kernel's own open (loaded in a cell), not used here
        comm_id = uuid.uuid4().hex
        cells = [{"id": "a", "kind": "code", "source": "x = 1"},
                 {"id": "b", "kind": "code", "source": "y = x + 1\nprint(y)"},
                 {"id": "m", "kind": "markdown"}]
        self.send_shell("comm_open", {"comm_id": comm_id, "target_name": "jupyterlab_reactive",
                                      "data": {"type": "open", "version": 1, "cells": cells}})
        msgs = self.comm_msgs(until=lambda o: sum(1 for m in o if m["content"].get("data", {}).get("type") == "facts") >= 1)
        datas = [m["content"]["data"] for m in msgs if m["content"].get("comm_id") == comm_id]
        hello = next(d for d in datas if d.get("type") == "hello")
        self.assertEqual((hello["supplies"], hello["names"], hello["language"]), ("facts", "last", "python"))
        f = {c["id"]: c for d in datas if d.get("type") == "facts" for c in d["cells"]}
        self.assertEqual(set(f), {"a", "b"})
        self.assertEqual(f["b"]["uses"], ["x"])
        self.assertTrue(f["b"]["effectful"])
        # an edit: facts only for what changed
        cells[0]["source"] = "x = 2\nimport math"
        self.send_shell("comm_msg", {"comm_id": comm_id, "data": {"type": "cells", "cells": cells}})
        msgs = self.comm_msgs(until=lambda o: any(m["content"].get("data", {}).get("type") == "facts" for m in o))
        facts = [c for m in msgs for c in m["content"].get("data", {}).get("cells", [])]
        self.assertEqual([c["id"] for c in facts], ["a"])
        self.assertEqual(facts[0]["defines"], ["x", "math"])

    def test_old_front_end_gets_unsupported(self):
        if self.xeus:
            self.skipTest("xeus-python can't take a comm opened by the front end")
        self.kc.execute("%load_ext jupyterlab_reactive", reply=True)
        self.comm_msgs(1)
        comm_id = uuid.uuid4().hex
        self.send_shell("comm_open", {"comm_id": comm_id, "target_name": "jupyterlab_reactive",
                                      "data": {"type": "open", "version": 0, "cells": []}})
        msgs = self.comm_msgs(3, until=lambda o: any(m["msg_type"] == "comm_close" for m in o))
        types = [m["content"].get("data", {}).get("type") for m in msgs if m["msg_type"] == "comm_msg"]
        self.assertIn("unsupported", types)

    def test_loaded_in_a_cell_opens_the_comm_itself(self):
        self.kc.execute("%load_ext jupyterlab_reactive", reply=True)
        msgs = self.comm_msgs(3, until=lambda o: any(m["msg_type"] == "comm_open" for m in o))
        opens = [m for m in msgs if m["msg_type"] == "comm_open"]
        self.assertEqual(len(opens), 1)
        self.assertEqual(opens[0]["content"]["target_name"], "jupyterlab_reactive")
        self.assertEqual(opens[0]["content"]["data"]["type"], "hello")
        comm_id = opens[0]["content"]["comm_id"]
        # the front end answers with the cells
        self.send_shell("comm_msg", {"comm_id": comm_id, "data": {"type": "cells", "cells": [
            {"id": "a", "kind": "code", "source": "%matplotlib inline\nz = 3"}]}})
        msgs = self.comm_msgs(until=lambda o: any(m["content"].get("data", {}).get("type") == "facts" for m in o))
        f = [c for m in msgs for c in m["content"].get("data", {}).get("cells", [])][0]
        self.assertEqual(f["defines"], ["z"])
        self.assertTrue(f["global"])


if __name__ == "__main__":
    unittest.main()

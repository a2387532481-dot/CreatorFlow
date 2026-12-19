from __future__ import annotations

import asyncio
import tempfile
import unittest
from pathlib import Path

from server.db import Store
from server.engine import DagEngine


class TestDagEngine(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.store = Store(Path(self._tmp.name) / "test.db")
        self.engine = DagEngine(self.store)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def test_start_resume_and_time_travel_fork(self) -> None:
        async def scenario() -> None:
            run_id = await self.engine.start_run(
                topic="多Agent三体系统实战",
                platforms=["xhs", "wechat", "bilibili"],
                tone="硬核干货",
                mode="demo",
            )
            run = self.store.get_run(run_id)
            assert run is not None
            self.assertEqual(run.status, "waiting_approval")
            by_id = {n.node_id: n for n in run.nodes}
            self.assertEqual(by_id["trend_researcher"].status, "completed")
            self.assertEqual(by_id["angle_strategist"].status, "completed")
            self.assertEqual(by_id["copy_xhs"].status, "pending")
            self.assertGreater(run.cost_summary.saved_pct, 0.0)

            await self.engine.resume_run(run_id, "angle_reversal", "突出省钱数据")
            completed = self.store.get_run(run_id)
            assert completed is not None
            self.assertEqual(completed.status, "completed")
            c_by_id = {n.node_id: n for n in completed.nodes}
            self.assertEqual(c_by_id["copy_xhs"].status, "completed")
            self.assertEqual(c_by_id["copy_wechat"].status, "completed")
            self.assertEqual(c_by_id["copy_bilibili"].status, "completed")
            self.assertEqual(c_by_id["quality_judge"].output_data["score"], 92)

            # Time-travel fork from copy_xhs: upstream nodes must be zero-cost cached
            forked_id = await self.engine.fork_run(run_id, "copy_xhs", override_instruction="语气更口语化", tone="情绪共鸣")
            forked = self.store.get_run(forked_id)
            assert forked is not None
            self.assertEqual(forked.parent_run_id, run_id)
            self.assertEqual(forked.forked_from_node, "copy_xhs")
            self.assertEqual(forked.status, "completed")
            f_by_id = {n.node_id: n for n in forked.nodes}
            self.assertEqual(f_by_id["trend_researcher"].cost_usd, 0.0)
            self.assertIn("(cached)", f_by_id["trend_researcher"].model_used)
            self.assertEqual(f_by_id["copy_wechat"].cost_usd, 0.0)
            self.assertGreater(f_by_id["copy_xhs"].cost_usd, 0.0)
            self.assertIn("情绪共鸣", f_by_id["copy_xhs"].output_data["body"])

        asyncio.run(scenario())


if __name__ == "__main__":
    unittest.main()

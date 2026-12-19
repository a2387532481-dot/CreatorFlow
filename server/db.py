from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from .models import CostSummary, NodeSnapshot, RunDetail, TraceEvent

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "creatorflow.db"

# Reference pricing per 1M tokens (USD) for routing cost telemetry.
BASELINE_STRONG_IN = 3.00
BASELINE_STRONG_OUT = 15.00


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class Store:
    """SQLite WAL persistence for runs, node checkpoints, and trace events."""

    def __init__(self, db_path: Path = DEFAULT_DB_PATH) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        try:
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.execute("PRAGMA foreign_keys=ON;")
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS runs (
                    id TEXT PRIMARY KEY,
                    topic TEXT NOT NULL,
                    platforms_json TEXT NOT NULL,
                    tone TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    status TEXT NOT NULL,
                    parent_run_id TEXT,
                    forked_from_node TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS node_snapshots (
                    run_id TEXT NOT NULL,
                    node_id TEXT NOT NULL,
                    label TEXT NOT NULL,
                    role TEXT NOT NULL,
                    status TEXT NOT NULL,
                    model_used TEXT NOT NULL DEFAULT '',
                    tier TEXT NOT NULL DEFAULT 'fast',
                    input_json TEXT NOT NULL DEFAULT '{}',
                    output_json TEXT NOT NULL DEFAULT '{}',
                    prompt_tokens INTEGER NOT NULL DEFAULT 0,
                    completion_tokens INTEGER NOT NULL DEFAULT 0,
                    cost_usd REAL NOT NULL DEFAULT 0.0,
                    latency_ms INTEGER NOT NULL DEFAULT 0,
                    started_at TEXT,
                    finished_at TEXT,
                    PRIMARY KEY (run_id, node_id),
                    FOREIGN KEY (run_id) REFERENCES runs(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS trace_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    run_id TEXT NOT NULL,
                    node_id TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    message TEXT NOT NULL,
                    payload_json TEXT NOT NULL DEFAULT '{}',
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (run_id) REFERENCES runs(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS eval_runs (
                    id TEXT PRIMARY KEY,
                    mode TEXT NOT NULL,
                    topics_count INTEGER NOT NULL,
                    all_strong_cost_usd REAL NOT NULL,
                    tiered_cost_usd REAL NOT NULL,
                    saved_pct REAL NOT NULL,
                    all_strong_latency_ms INTEGER NOT NULL,
                    tiered_latency_ms INTEGER NOT NULL,
                    avg_quality_score REAL NOT NULL,
                    details_json TEXT NOT NULL DEFAULT '[]',
                    created_at TEXT NOT NULL
                );
                """
            )

    def create_run(
        self,
        run_id: str,
        topic: str,
        platforms: list[str],
        tone: str,
        mode: str,
        parent_run_id: str | None = None,
        forked_from_node: str | None = None,
    ) -> None:
        now = utc_now()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO runs (id, topic, platforms_json, tone, mode, status, parent_run_id, forked_from_node, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'running', ?, ?, ?, ?)
                """,
                (run_id, topic, json.dumps(platforms), tone, mode, parent_run_id, forked_from_node, now, now),
            )

    def update_run_status(self, run_id: str, status: str) -> None:
        with self._connect() as conn:
            conn.execute("UPDATE runs SET status = ?, updated_at = ? WHERE id = ?", (status, utc_now(), run_id))

    def upsert_node(self, node: NodeSnapshot) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO node_snapshots (
                    run_id, node_id, label, role, status, model_used, tier,
                    input_json, output_json, prompt_tokens, completion_tokens,
                    cost_usd, latency_ms, started_at, finished_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(run_id, node_id) DO UPDATE SET
                    label=excluded.label,
                    role=excluded.role,
                    status=excluded.status,
                    model_used=excluded.model_used,
                    tier=excluded.tier,
                    input_json=excluded.input_json,
                    output_json=excluded.output_json,
                    prompt_tokens=excluded.prompt_tokens,
                    completion_tokens=excluded.completion_tokens,
                    cost_usd=excluded.cost_usd,
                    latency_ms=excluded.latency_ms,
                    started_at=excluded.started_at,
                    finished_at=excluded.finished_at
                """,
                (
                    node.run_id,
                    node.node_id,
                    node.label,
                    node.role,
                    node.status,
                    node.model_used,
                    node.tier,
                    json.dumps(node.input_data, ensure_ascii=False),
                    json.dumps(node.output_data, ensure_ascii=False),
                    node.prompt_tokens,
                    node.completion_tokens,
                    node.cost_usd,
                    node.latency_ms,
                    node.started_at,
                    node.finished_at,
                ),
            )

    def add_trace(self, run_id: str, node_id: str, event_type: str, message: str, payload: dict[str, Any] | None = None) -> TraceEvent:
        now = utc_now()
        payload_dict = payload or {}
        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO trace_events (run_id, node_id, event_type, message, payload_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (run_id, node_id, event_type, message, json.dumps(payload_dict, ensure_ascii=False), now),
            )
            return TraceEvent(
                id=int(cur.lastrowid),
                run_id=run_id,
                node_id=node_id,
                event_type=event_type,
                message=message,
                payload=payload_dict,
                created_at=now,
            )

    def list_runs(self, limit: int = 30) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, topic, platforms_json, tone, mode, status, parent_run_id, forked_from_node, created_at, updated_at FROM runs ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [
                {
                    "id": r["id"],
                    "topic": r["topic"],
                    "platforms": json.loads(r["platforms_json"]),
                    "tone": r["tone"],
                    "mode": r["mode"],
                    "status": r["status"],
                    "parent_run_id": r["parent_run_id"],
                    "forked_from_node": r["forked_from_node"],
                    "created_at": r["created_at"],
                    "updated_at": r["updated_at"],
                }
                for r in rows
            ]

    def get_run(self, run_id: str) -> RunDetail | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone()
            if not row:
                return None
            node_rows = conn.execute("SELECT * FROM node_snapshots WHERE run_id = ?", (run_id,)).fetchall()
            trace_rows = conn.execute("SELECT * FROM trace_events WHERE run_id = ? ORDER BY id ASC", (run_id,)).fetchall()

        nodes = [
            NodeSnapshot(
                run_id=nr["run_id"],
                node_id=nr["node_id"],
                label=nr["label"],
                role=nr["role"],
                status=nr["status"],
                model_used=nr["model_used"],
                tier=nr["tier"],
                input_data=json.loads(nr["input_json"]),
                output_data=json.loads(nr["output_json"]),
                prompt_tokens=nr["prompt_tokens"],
                completion_tokens=nr["completion_tokens"],
                cost_usd=nr["cost_usd"],
                latency_ms=nr["latency_ms"],
                started_at=nr["started_at"],
                finished_at=nr["finished_at"],
            )
            for nr in node_rows
        ]
        traces = [
            TraceEvent(
                id=tr["id"],
                run_id=tr["run_id"],
                node_id=tr["node_id"],
                event_type=tr["event_type"],
                message=tr["message"],
                payload=json.loads(tr["payload_json"]),
                created_at=tr["created_at"],
            )
            for tr in trace_rows
        ]
        total_in = sum(n.prompt_tokens for n in nodes)
        total_out = sum(n.completion_tokens for n in nodes)
        total_cost = round(sum(n.cost_usd for n in nodes), 6)
        baseline = round((total_in * BASELINE_STRONG_IN + total_out * BASELINE_STRONG_OUT) / 1_000_000, 6)
        saved_pct = round(((baseline - total_cost) / baseline * 100.0) if baseline > 0 else 0.0, 1)
        total_latency = sum(n.latency_ms for n in nodes)

        return RunDetail(
            id=row["id"],
            topic=row["topic"],
            platforms=json.loads(row["platforms_json"]),
            tone=row["tone"],
            mode=row["mode"],
            status=row["status"],
            parent_run_id=row["parent_run_id"],
            forked_from_node=row["forked_from_node"],
            created_at=row["created_at"],
            updated_at=row["updated_at"],
            nodes=nodes,
            traces=traces,
            cost_summary=CostSummary(
                total_prompt_tokens=total_in,
                total_completion_tokens=total_out,
                total_cost_usd=total_cost,
                baseline_strong_cost_usd=baseline,
                saved_pct=max(0.0, saved_pct),
                total_latency_ms=total_latency,
            ),
        )

    def save_eval_run(self, record: dict[str, Any]) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO eval_runs (
                    id, mode, topics_count, all_strong_cost_usd, tiered_cost_usd,
                    saved_pct, all_strong_latency_ms, tiered_latency_ms,
                    avg_quality_score, details_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["id"],
                    record["mode"],
                    record["topics_count"],
                    record["all_strong_cost_usd"],
                    record["tiered_cost_usd"],
                    record["saved_pct"],
                    record["all_strong_latency_ms"],
                    record["tiered_latency_ms"],
                    record["avg_quality_score"],
                    json.dumps(record["details"], ensure_ascii=False),
                    record["created_at"],
                ),
            )

    def list_eval_runs(self, limit: int = 10) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM eval_runs ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [
                {
                    "id": r["id"],
                    "mode": r["mode"],
                    "topics_count": r["topics_count"],
                    "all_strong_cost_usd": r["all_strong_cost_usd"],
                    "tiered_cost_usd": r["tiered_cost_usd"],
                    "saved_pct": r["saved_pct"],
                    "all_strong_latency_ms": r["all_strong_latency_ms"],
                    "tiered_latency_ms": r["tiered_latency_ms"],
                    "avg_quality_score": r["avg_quality_score"],
                    "details": json.loads(r["details_json"]),
                    "created_at": r["created_at"],
                }
                for r in rows
            ]

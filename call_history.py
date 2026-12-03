"""Durable metadata for local model calls. Input, output and keys stay out of the log."""
import datetime
import threading
import time
import uuid
from pathlib import Path

from studio_store import Problem, atomic_write, json_bytes, parse_json


def instant():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="milliseconds")


class CallHistory:
    def __init__(self, folder):
        self.path = Path(folder) / "call-history.json"
        self.lock = threading.Lock()
        self.records = []
        if self.path.exists():
            loaded = parse_json(self.path.read_bytes())
            if isinstance(loaded, list):
                self.records = [r for r in loaded if isinstance(r, dict) and isinstance(r.get("id"), str)]
        changed = False
        for record in self.records:
            if record.get("status") == "running":
                record.update(status="interrupted", finishedAt=instant(), error="工作台在调用结束前关闭。")
                changed = True
        if changed:
            self.write()

    def write(self):
        # Preserve in-flight entries when older completed calls roll off.
        active = [r for r in self.records if r["status"] == "running"]
        ended = [r for r in self.records if r["status"] != "running"][:400]
        self.records = sorted(active + ended, key=lambda r: r["startedAt"], reverse=True)
        atomic_write(self.path, json_bytes(self.records))

    def snapshot(self):
        with self.lock:
            return {"records": [dict(r) for r in self.records]}

    def clear_finished(self):
        with self.lock:
            self.records = [r for r in self.records if r["status"] == "running"]
            self.write()
            return {"records": [dict(r) for r in self.records]}

    def run(self, label, fn):
        record = dict(id=uuid.uuid4().hex, label=label, status="running", startedAt=instant(),
                      finishedAt="", elapsedMs=0, error="")
        start = time.monotonic()
        with self.lock:
            self.records.insert(0, record)
            self.write()
        try:
            result = fn()
        except Exception as exc:
            self.finish(record, start, "failed", f"调用返回错误（{exc.status}）。" if isinstance(exc, Problem) else "调用未完成。")
            raise
        self.finish(record, start, "success", "")
        return result

    def finish(self, record, start, status, error):
        with self.lock:
            record.update(status=status, finishedAt=instant(), elapsedMs=round((time.monotonic()-start)*1000), error=error)
            self.write()

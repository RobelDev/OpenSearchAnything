"""In-memory job status tracker.

Hackathon-grade: lives in one process, lost on restart. For demo use only.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from threading import Lock
from typing import Any, Literal

JobStatus = Literal["queued", "processing", "indexed", "failed"]


@dataclass
class Job:
    file_id: str
    file_name: str
    status: JobStatus = "queued"
    result: dict[str, Any] = field(default_factory=dict)
    error: str | None = None


_jobs: dict[str, Job] = {}
_lock = Lock()


def put(job: Job) -> None:
    with _lock:
        _jobs[job.file_id] = job


def get(file_id: str) -> Job | None:
    with _lock:
        return _jobs.get(file_id)


def update(file_id: str, **fields: Any) -> None:
    with _lock:
        job = _jobs.get(file_id)
        if not job:
            return
        for k, v in fields.items():
            setattr(job, k, v)


def list_all() -> list[Job]:
    with _lock:
        return list(_jobs.values())

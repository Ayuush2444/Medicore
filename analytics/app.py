from collections import Counter
from datetime import datetime
from typing import Literal

import numpy as np
from fastapi import FastAPI
from pydantic import AwareDatetime, BaseModel, Field, model_validator

app = FastAPI(title="MediCore Operational Analytics", version="1.0")
Metric = Literal[
    "appointment-utilization",
    "provider-utilization",
    "average-waiting-time",
    "laboratory-turnaround",
    "population",
    "department-performance",
    "operational-trends",
]
MINS = 60


class Operation(BaseModel):
    provider: str = Field(min_length=1, max_length=80)
    department: str = Field(min_length=1, max_length=80)
    population_group: str = Field(min_length=1, max_length=80)
    status: Literal[
        "requested",
        "confirmed",
        "checked_in",
        "in_progress",
        "completed",
        "cancelled",
        "no_show",
    ]
    scheduled_at: AwareDatetime
    checked_in_at: AwareDatetime | None = None
    started_at: AwareDatetime | None = None
    lab_ordered_at: AwareDatetime | None = None
    lab_reported_at: AwareDatetime | None = None

    @model_validator(mode="after")
    def validate_timestamp_order(self):
        for start, end in (
            (self.checked_in_at, self.started_at),
            (self.lab_ordered_at, self.lab_reported_at),
        ):
            if end and (start is None or end < start):
                raise ValueError("End time requires a preceding start time")
        return self


class OperationalDataset(BaseModel):
    records: list[Operation] = Field(max_length=10_000)


class MetricResult(BaseModel):
    metric: Metric
    sample_size: int
    values: dict[str, float | None]


@app.get("/health")
def health():
    return {"status": "ready"}


def mean_minutes(pairs: list[tuple[datetime | None, datetime | None]]) -> float | None:
    values = [
        (end - start).total_seconds() / MINS for start, end in pairs if start and end
    ]
    return round(float(np.mean(values)), 2) if values else None


@app.post("/v1/metrics/{metric}", response_model=MetricResult)
def report(metric: Metric, dataset: OperationalDataset):
    records = dataset.records
    if metric == "appointment-utilization":
        complete = sum(record.status == "completed" for record in records)
        values = {
            "completion_ratio": round(complete / len(records), 4) if records else None
        }
    elif metric == "average-waiting-time":
        values = {
            "minutes": mean_minutes([(r.checked_in_at, r.started_at) for r in records])
        }
    elif metric == "laboratory-turnaround":
        values = {
            "minutes": mean_minutes(
                [(r.lab_ordered_at, r.lab_reported_at) for r in records]
            )
        }
    elif metric == "population":
        values = dict(Counter(r.population_group for r in records))
    elif metric == "operational-trends":
        values = dict(
            sorted(Counter(r.scheduled_at.date().isoformat() for r in records).items())
        )
    else:
        groups = [
            r.provider if metric == "provider-utilization" else r.department
            for r in records
        ]
        total = Counter(groups)
        completed = Counter(
            group
            for group, r in zip(groups, records, strict=True)
            if r.status == "completed"
        )
        values = {
            group: round(completed[group] / count, 4)
            for group, count in sorted(total.items())
        }
    return MetricResult(metric=metric, sample_size=len(records), values=values)

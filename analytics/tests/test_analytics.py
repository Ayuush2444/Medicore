from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from analytics.app import app
from analytics.processing import process

client = TestClient(app)


@pytest.mark.parametrize(
    "metric",
    [
        "appointment-utilization",
        "provider-utilization",
        "average-waiting-time",
        "laboratory-turnaround",
        "population",
        "department-performance",
        "operational-trends",
    ],
)
def test_metrics_with_empty_input(metric):
    result = client.post(f"/v1/metrics/{metric}", json={"records": []})
    assert result.status_code == 200
    assert result.json()["sample_size"] == 0


def test_metrics_reject_unknown_status():
    result = client.post(
        "/v1/metrics/appointment-utilization", json={"records": [{"status": "unknown"}]}
    )
    assert result.status_code == 422


@pytest.mark.parametrize(
    "kind,accepted,rejected",
    [
        ("laboratory", 2, 4),
        ("appointments", 1, 1),
        ("schedules", 1, 0),
        ("operations", 1, 1),
    ],
)
def test_csv_cleaning(kind, accepted, rejected):
    _, report = process(Path(f"analytics/datasets/{kind}.csv"), kind)
    assert report["accepted"] == accepted
    assert report["rejected"] == rejected

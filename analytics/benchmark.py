import json
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter

from fastapi.testclient import TestClient

from analytics.app import app
from analytics.processing import process


def measure():
    row_count = 10_000
    example = {
        "provider": "Provider A",
        "department": "Outpatient",
        "population_group": "Group A",
        "status": "completed",
        "scheduled_at": "2026-12-03T03:00:00Z",
    }
    with TemporaryDirectory(dir="evidence") as directory:
        path = Path(directory) / "operations.csv"
        path.write_text(
            "record_id,department,wait_minutes\n"
            + "".join(f"syn-{i},Outpatient,{i % 50}\n" for i in range(row_count)),
            encoding="utf8",
        )
        start = perf_counter()
        _, report = process(path, "operations")
        csv_ms = round((perf_counter() - start) * 1000, 2)
    with TestClient(app) as client:
        durations = []
        for _ in range(5):
            start = perf_counter()
            response = client.post(
                "/v1/metrics/appointment-utilization",
                json={"records": [example] * row_count},
            )
            durations.append(round((perf_counter() - start) * 1000, 2))
            response.raise_for_status()
            assert response.json()["sample_size"] == row_count
    evidence = {
        "rows": row_count,
        "csv_accepted": report["accepted"],
        "csv_elapsed_ms": csv_ms,
        "in_process_api_elapsed_ms": durations,
    }
    print(json.dumps(evidence, indent=2))


if __name__ == "__main__":
    measure()

import argparse
import csv
import json
from pathlib import Path

import numpy as np
import pandas as pd

CONTRACTS = {
    "laboratory": ("record_id", "test_code", "unit", "value"),
    "appointments": ("record_id", "starts_at", "duration_minutes"),
    "schedules": ("record_id", "starts_at", "ends_at"),
    "operations": ("record_id", "department", "wait_minutes"),
}
LAB_UNITS = {"SYN-A": "unit/A", "SYN-B": "unit/B"}


def process(source: Path, kind: str) -> tuple[pd.DataFrame, dict]:
    columns = CONTRACTS[kind]
    issues = []
    rows = []
    with source.open(newline="", encoding="utf-8-sig") as stream:
        reader = csv.DictReader(stream, strict=True)
        if reader.fieldnames != list(columns):
            raise ValueError(f"Expected CSV columns {', '.join(columns)}")
        try:
            for row in reader:
                if None in row or any(
                    not value or not value.strip() for value in row.values()
                ):
                    issues.append(
                        {"line": reader.line_num, "reason": "missing_or_extra_fields"}
                    )
                    continue
                rows.append(
                    {"line": reader.line_num, **{k: v.strip() for k, v in row.items()}}
                )
        except csv.Error:
            issues.append({"line": reader.line_num, "reason": "malformed_csv"})

    data = pd.DataFrame(rows, columns=("line", *columns))
    valid = ~data["record_id"].duplicated()
    if kind == "laboratory":
        number = pd.to_numeric(data["value"], errors="coerce")
        valid &= np.isfinite(number) & data["test_code"].map(LAB_UNITS).eq(data["unit"])
    elif kind == "operations":
        number = pd.to_numeric(data["wait_minutes"], errors="coerce")
        valid &= np.isfinite(number) & number.ge(0)
    else:
        starts = pd.to_datetime(
            data["starts_at"], errors="coerce", utc=True, format="ISO8601"
        )
        valid &= starts.notna() & data["starts_at"].str.contains(
            r"(?:Z|[+-]\d{2}:\d{2})$"
        )
        if kind == "schedules":
            ends = pd.to_datetime(
                data["ends_at"], errors="coerce", utc=True, format="ISO8601"
            )
            valid &= ends.gt(starts) & data["ends_at"].str.contains(
                r"(?:Z|[+-]\d{2}:\d{2})$"
            )
        else:
            number = pd.to_numeric(data["duration_minutes"], errors="coerce")
            valid &= number.between(5, 120) & number.mod(1).eq(0)

    issues.extend(
        {"line": int(line), "reason": "duplicate_or_invalid_value"}
        for line in data.loc[~valid, "line"]
    )
    cleaned = data.loc[valid, list(columns)]
    return cleaned, {
        "kind": kind,
        "accepted": len(cleaned),
        "rejected": len(issues),
        "issues": issues,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("kind", choices=CONTRACTS)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    result, summary = process(args.source, args.kind)
    args.output.mkdir(parents=True, exist_ok=True)
    result.to_csv(args.output / "cleaned.csv", index=False)
    (args.output / "validation.json").write_text(
        json.dumps(summary, indent=2) + "\n", encoding="utf-8"
    )

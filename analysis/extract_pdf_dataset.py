#!/usr/bin/env python3
"""
Extract the task dataset from the Google Sheets PDF export.

The PDF export clips long cells at column boundaries, so a few characters can
spill into the next column (e.g. "Review Databas" | "eQuality Assuranc" | "No").
This script repairs those spills, restores the fixed vocabularies, and writes a
clean 21-column CSV.

Usage:
    python3 analysis/extract_pdf_dataset.py \
      --pdf "/path/To-Do List DataSet - Google Sheets.pdf" \
      --out data/task_delay_dataset.csv
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import itertools
import os

import pdfplumber

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

HEADERS = [
    "Task ID", "Task Creation", "Due Date", "Date Shifted", "Date Completed",
    "Repeated Task", "Deadline", "Actual Complete Date", "Priority", "Task Name",
    "Category", "is_repeated", "allocated_lead_days", "is_shifted", "shift_count",
    "shift_days", "Shift Reason", "completion_difference_days",
    "actual_duration_days", "is_delayed", "delay_status",
]

VERBS = [
    "Analyze", "Audit", "Automate", "Deploy", "Design", "Implement",
    "Migrate", "Optimize", "Refactor", "Review",
]
OBJECTS = [
    "API Gateway", "Auth Service", "Billing Pipeline", "Cloud Storage",
    "Dashboard", "Database Index", "Performance", "Quarterly",
    "Security Patch", "User Onboarding",
]
FULL_NAMES = [f"{v} {o}" for v, o in itertools.product(VERBS, OBJECTS)]

CATEGORIES = {
    "Finance & Comp": "Finance & Compliance",
    "DevOps & Infras": "DevOps & Infrastructure",
    "Data Engineerin": "Data Engineering",
    "Software Engine": "Software Engineering",
    "Quality Assuranc": "Quality Assurance",
    "Operations": "Operations",
    "Product Design": "Product Design",
    "Marketing & Con": "Marketing & Communications",
}
SHIFT_REASONS = {
    "None": "None",
    "Scope Expansion": "Scope Expansion",
    "Client Feedback": "Client Feedback",
    "Technical Roadbl": "Technical Roadblock",
    "Dependency Blo": "Dependency Block",
    "Resource Realloc": "Resource Reallocation",
}


def canonical_name(fragment: str) -> str:
    frag = fragment.strip()
    matches = [name for name in FULL_NAMES if name.startswith(frag)]
    if len(matches) == 1:
        return matches[0]
    if matches:
        return min(matches, key=len)
    # Already full, or an unexpected variant — keep it.
    return frag


def fixed_vocab(value: str, table: dict[str, str]) -> str:
    v = value.strip()
    if v in table:
        return table[v]
    # The PDF occasionally renders a stray boundary character in front of a
    # cell. Strip up to three leading characters until a known value matches.
    for i in range(1, min(4, len(v))):
        candidate = v[i:]
        for key, full in table.items():
            if candidate.startswith(key) or key.startswith(candidate):
                return full
    for key, full in table.items():
        if v.startswith(key) or key.startswith(v):
            return full
    return v


def clean_date(value: str) -> str:
    v = value.strip()
    if not v:
        return ""
    for fmt in ("%d-%m-%Y", "%d/%m/%Y", "%Y-%m-%d"):
        try:
            return dt.datetime.strptime(v, fmt).date().isoformat()
        except ValueError:
            continue
    return v


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", default=os.path.join(
        "/Users/nikhilbadhireddy/Documents/Hackthon",
        "To-Do List DataSet - Google Sheets.pdf"))
    ap.add_argument("--out", default=os.path.join(ROOT, "data", "task_delay_dataset.csv"))
    args = ap.parse_args()

    rows = []
    with pdfplumber.open(args.pdf) as pdf:
        for page in pdf.pages:
            for table in page.extract_tables():
                for r in table:
                    if not r[0] or not str(r[0]).strip().startswith("TSK-"):
                        continue
                    r = [(c or "").strip() for c in r]

                    name, category, repeated = r[9], r[10], r[11]
                    # Characters that spilled right: move them back one column.
                    while category and category[0].islower():
                        name += category[0]
                        category = category[1:]
                    while repeated and repeated[0].islower():
                        category += repeated[0]
                        repeated = repeated[1:]

                    clean = list(r)
                    clean[1] = clean_date(r[1])
                    clean[2] = clean_date(r[2])
                    clean[3] = clean_date(r[3])
                    clean[4] = clean_date(r[4])
                    clean[6] = clean_date(r[6])
                    clean[7] = clean_date(r[7])
                    clean[8] = r[8]
                    clean[9] = canonical_name(name)
                    clean[10] = fixed_vocab(category, CATEGORIES)
                    clean[11] = repeated
                    clean[16] = fixed_vocab(r[16], SHIFT_REASONS)
                    rows.append(clean)

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(HEADERS)
        w.writerows(rows)

    print(f"Wrote {len(rows)} rows to {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

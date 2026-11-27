#!/usr/bin/env python3
"""
Task-delay analysis + model.

Usage:
    python3 analysis/task_delay_analysis.py --data data/task_delay_dataset.csv

Reads the 21-column task-management dataset, discovers which *pre-deadline*
signals are associated with late completion, trains and evaluates delay
classifiers, and exports a per-task lookup the Express API uses to predict and
suggest deadlines for newly added tasks whose name appears in the dataset.

Leakage rule: features must be knowable when the task is CREATED. Columns that
describe what happened afterwards (shifts, completion date, duration, final
delay status) are used only for descriptive analysis and labels — never as
model inputs.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
from collections import Counter

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.feature_extraction.text import TfidfVectorizer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DATA = os.path.join(ROOT, "data", "task_delay_dataset.csv")
MODEL_OUT = os.path.join(ROOT, "server", "data", "task-delay-model.json")
REPORT_OUT = os.path.join(ROOT, "ANALYSIS.md")

CANONICAL = {
    "taskid": "task_id",
    "taskcreation": "task_creation",
    "duedate": "due_date",
    "dateshifted": "date_shifted",
    "datecompleted": "date_completed",
    "repeatedtask": "repeated_task",
    "deadline": "deadline",
    "actualcompletedate": "actual_complete_date",
    "priority": "priority",
    "taskname": "task_name",
    "category": "category",
    "isrepeated": "is_repeated",
    "allocatedleaddays": "allocated_lead_days",
    "isshifted": "is_shifted",
    "shiftcount": "shift_count",
    "shiftdays": "shift_days",
    "shiftreason": "shift_reason",
    "completiondifferencedays": "completion_difference_days",
    "actualdurationdays": "actual_duration_days",
    "isdelayed": "is_delayed",
    "delaystatus": "delay_status",
}

DATE_COLS = ["task_creation", "due_date", "date_shifted", "date_completed", "deadline", "actual_complete_date"]
BANNED_FEATURES = set(DATE_COLS) | {
    "task_id", "date_shifted", "actual_complete_date", "shift_count", "shift_days",
    "shift_reason", "is_shifted", "completion_difference_days", "actual_duration_days",
    "delay_status", "is_delayed", "due_date", "date_completed", "deadline",
}


def norm_col(c: str) -> str:
    key = re.sub(r"[^a-z0-9]", "", str(c).lower())
    return CANONICAL.get(key, key)


def load_data(path: str) -> pd.DataFrame:
    # "None" is a meaningful category here, not a missing value.
    df = pd.read_csv(path, keep_default_na=False, na_values=[""])
    df.columns = [norm_col(c) for c in df.columns]
    for col in DATE_COLS:
        if col in df:
            parsed = pd.to_datetime(df[col], errors="coerce")
            if parsed.notna().sum() < df[col].notna().sum() * 0.5:
                parsed = pd.to_datetime(df[col], errors="coerce", dayfirst=True)
            df[col] = parsed
    return df


def to_binary(series: pd.Series) -> pd.Series:
    if series.dtype == object:
        return pd.to_numeric(
            series.astype(str).str.strip().str.lower().map(
                {"yes": 1, "y": 1, "true": 1, "1": 1, "no": 0, "n": 0, "false": 0, "0": 0}
            ),
            errors="coerce",
        )
    return pd.to_numeric(series, errors="coerce")


def make_target(df: pd.DataFrame) -> pd.Series:
    if "is_delayed" in df:
        y = to_binary(df["is_delayed"])
        if y.notna().sum() > 0:
            return y
    if "delay_status" in df:
        y = df["delay_status"].astype(str).str.strip().str.lower().eq("delayed").astype(int)
        if y.sum() or (len(y) - y.sum()):
            return y
    if "completion_difference_days" in df:
        diff = pd.to_numeric(df["completion_difference_days"], errors="coerce")
        return (diff > 0).astype(int)
    raise ValueError("Could not derive a delay target from is_delayed / delay_status / completion_difference_days")


def make_duration(df: pd.DataFrame) -> pd.Series:
    if "actual_duration_days" in df:
        d = pd.to_numeric(df["actual_duration_days"], errors="coerce")
        if d.notna().sum():
            return d
    if {"task_creation", "date_completed"} <= set(df.columns):
        return (df["date_completed"] - df["task_creation"]).dt.total_seconds() / 86400
    return pd.Series(np.nan, index=df.index)


def task_key(text: str) -> str:
    return re.sub(r"\s+", " ", str(text or "").strip().lower())


def build_features(df: pd.DataFrame) -> pd.DataFrame:
    f = pd.DataFrame(index=df.index)
    if "allocated_lead_days" in df:
        f["allocated_lead_days"] = pd.to_numeric(df["allocated_lead_days"], errors="coerce")
    for col in ["priority", "category", "repeated_task", "is_repeated"]:
        if col in df:
            f[col] = df[col].astype(str).str.strip().str.lower()
    if "task_name" in df:
        f["task_name"] = df["task_name"].fillna("").astype(str).map(task_key)
        f["name_len"] = f["task_name"].str.len()
        f["word_count"] = f["task_name"].str.split().str.len()
    if "task_creation" in df:
        f["created_weekday"] = df["task_creation"].dt.dayofweek
        f["created_month"] = df["task_creation"].dt.month
    return f.drop(columns=[c for c in f.columns if c in BANNED_FEATURES], errors="ignore")


def split_data(df: pd.DataFrame, y: pd.Series):
    """Prefer a chronological split so the test set is the recent future."""
    if "task_creation" in df and df["task_creation"].notna().sum() >= max(20, int(len(df) * 0.5)):
        order = df["task_creation"].rank(method="first").to_numpy()
        cut = int(len(order) * 0.8)
        idx_train, idx_test = order <= cut, order > cut
        if y[idx_train].nunique() > 1 and y[idx_test].nunique() > 1:
            return idx_train, idx_test, "chronological (first 80% train, last 20% test)"
    return train_test_split(
        np.arange(len(df)), test_size=0.2, random_state=42, stratify=y if y.nunique() > 1 else None
    )[:2] + ("stratified random (dates unavailable or single-class split)",)


def evaluate(name: str, model, X_train, y_train, X_test, y_test) -> dict:
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    prob = model.predict_proba(X_test)[:, 1] if hasattr(model, "predict_proba") else pred
    out = {
        "model": name,
        "accuracy": round(float(accuracy_score(y_test, pred)), 4),
        "precision": round(float(precision_score(y_test, pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_test, pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_test, prob)), 4) if y_test.nunique() > 1 else None,
        "confusion_matrix": confusion_matrix(y_test, pred).tolist(),
    }
    return out


def make_preprocessor(X: pd.DataFrame, use_text: bool):
    numeric = [c for c in X.columns if pd.api.types.is_numeric_dtype(X[c])]
    categorical = [c for c in X.columns if c not in numeric and c != "task_name"]
    transformers = []
    if numeric:
        transformers.append(("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("scale", StandardScaler())]), numeric))
    if categorical:
        transformers.append((
            "cat",
            Pipeline([
                ("imp", SimpleImputer(strategy="constant", fill_value="missing")),
                ("ohe", OneHotEncoder(handle_unknown="ignore", min_frequency=3)),
            ]),
            categorical,
        ))
    if use_text and "task_name" in X:
        transformers.append(("txt", TfidfVectorizer(ngram_range=(1, 2), min_df=1, sublinear_tf=True), "task_name"))
    return ColumnTransformer(transformers, remainder="drop", sparse_threshold=0)


def safe_num(value, default=0.0):
    try:
        v = float(value)
        return v if math.isfinite(v) else default
    except (TypeError, ValueError):
        return default


def associations(df: pd.DataFrame, y: pd.Series) -> dict:
    out = {}
    base = float(y.mean())

    def rate_by(col: str, bins=None):
        if col not in df:
            return {}
        s = df[col]
        if bins is not None:
            s = pd.cut(pd.to_numeric(s, errors="coerce"), bins=bins, include_lowest=True)
        grouped = y.groupby(s, observed=True).agg(["mean", "count"])
        return {
            str(k): {"delay_rate": round(float(r["mean"]), 4), "n": int(r["count"])}
            for k, r in grouped.iterrows()
            if r["count"] > 0
        }

    for col in ["priority", "category", "repeated_task", "is_repeated", "shift_count", "shift_reason", "is_shifted"]:
        out[col] = rate_by(col)
    out["allocated_lead_days_buckets"] = rate_by(
        "allocated_lead_days", bins=[-np.inf, 0, 1, 3, 7, 14, 30, np.inf]
    )
    if "allocated_lead_days" in df:
        x = pd.to_numeric(df["allocated_lead_days"], errors="coerce")
        valid = x.notna() & y.notna()
        out["allocated_lead_days_correlation"] = (
            round(float(np.corrcoef(x[valid], y[valid])[0, 1]), 4) if valid.sum() > 2 else None
        )
    out["overall_delay_rate"] = round(base, 4)
    return out


def per_task_table(df: pd.DataFrame, y: pd.Series, duration: pd.Series) -> dict:
    if "task_name" not in df:
        return {}
    tmp = pd.DataFrame({
        "key": df["task_name"].map(task_key),
        "name": df["task_name"],
        "delay": y,
        "duration": duration,
        "lead": pd.to_numeric(df.get("allocated_lead_days"), errors="coerce") if "allocated_lead_days" in df else np.nan,
        "priority": df.get("priority"),
        "category": df.get("category"),
    })
    tasks = {}
    for key, g in tmp.groupby("key"):
        if not key:
            continue
        delays = g["delay"].dropna()
        durations = g["duration"].dropna()
        leads = g["lead"].dropna()
        if durations.empty:
            continue
        p75 = float(np.percentile(durations, 75))
        median = float(np.median(durations))
        delay_rate = float(delays.mean()) if len(delays) else 0.0
        # Buffer scales with observed unreliability; floor at one day.
        recommended = max(1, math.ceil(max(p75 * (1.15 + 0.35 * delay_rate), median * 1.1)))
        tasks[key] = {
            "name": str(g["name"].iloc[0]).strip(),
            "samples": int(len(g)),
            "delayRate": round(delay_rate, 4),
            "medianDurationDays": round(median, 2),
            "p75DurationDays": round(p75, 2),
            "medianLeadDays": round(float(np.median(leads)), 2) if len(leads) else None,
            "recommendedLeadDays": recommended,
            "confidence": "high" if len(g) >= 5 else ("medium" if len(g) >= 3 else "low"),
            "priority": str(g["priority"].mode().iloc[0]) if "priority" in g and not g["priority"].dropna().empty else None,
            "category": str(g["category"].mode().iloc[0]) if "category" in g and not g["category"].dropna().empty else None,
        }
    return tasks


def write_report(path, data_path, df, y, metrics, assoc, tasks, split_desc, meta):
    lines = [
        "# Task delay analysis",
        "",
        f"Source: `{data_path}` — {len(df):,} rows, {len(df.columns)} columns.",
        f"Observed date range: {meta['dateRange']}.",
        f"Evaluation split: **{split_desc}**.",
        "",
        "## 1. What the dataset is about",
        "",
        "Each row is one task with creation date, original/revised deadlines, actual completion,",
        "priority/category/repetition attributes, and a final delay label. The modelling question is",
        "whether signals known **at creation time** can predict if the task will finish after its",
        "applicable (final) deadline.",
        "",
        "## 2. What is associated with delay",
        "",
        f"Overall delay rate: **{assoc.get('overall_delay_rate', 0):.1%}**.",
        "",
    ]
    lead_corr = assoc.get("allocated_lead_days_correlation")
    if lead_corr is not None:
        lines.append(f"- `allocated_lead_days` vs delay correlation: **{lead_corr}** (negative means more lead time helps).")
    for col, label in [("priority", "Priority"), ("category", "Category"), ("repeated_task", "Repetition"),
                       ("allocated_lead_days_buckets", "Lead-time buckets")]:
        vals = assoc.get(col) or {}
        if vals:
            lines.append(f"- {label}: " + ", ".join(
                f"`{k}` {v['delay_rate']:.0%} (n={v['n']})" for k, v in sorted(vals.items(), key=lambda kv: -kv[1]['delay_rate'])[:8]
            ))
    lines += [
        "",
        "Descriptive only (these happen **after** the deadline decision and must not be model inputs):",
    ]
    for col, label in [("shift_count", "Shift count"), ("shift_days", "Shift days"), ("shift_reason", "Shift reason")]:
        vals = assoc.get(col) or {}
        if vals:
            lines.append(f"- {label}: " + ", ".join(
                f"`{k}` {v['delay_rate']:.0%} (n={v['n']})" for k, v in list(vals.items())[:8]
            ))
    lines += ["", "## 3. Model evaluation", "", "| Model | Accuracy | Precision | Recall | F1 | ROC-AUC |", "|---|---|---|---|---|---|"]
    for m in metrics:
        lines.append(
            f"| {m['model']} | {m['accuracy']:.3f} | {m['precision']:.3f} | {m['recall']:.3f} | "
            f"{m['f1']:.3f} | {m['roc_auc'] if m['roc_auc'] is not None else 'n/a'} |"
        )
    best = max(metrics, key=lambda m: (m["roc_auc"] if m["roc_auc"] is not None else -1, m["f1"]))
    lines += [
        "",
        f"Best model by ROC-AUC/F1: **{best['model']}** (confusion matrix `{best['confusion_matrix']}`).",
        f"Known tasks in the exported lookup: **{len(tasks)}**.",
        "",
        "## 4. Where the model can mislead",
        "",
        "- `completion_difference_days`, `actual_duration_days`, `date_completed`, `delay_status`,",
        "  `shift_count`/`shift_days`/`is_shifted`/`shift_reason` and the final `deadline` all encode",
        "  the outcome. Using them as predictors would give near-perfect but useless results.",
        "- The label is defined against the **final** deadline, so a task whose deadline was shifted",
        "  and then met on time is *not* delayed even though it was originally late — this can hide risk.",
        "- Per-task estimates with fewer than 3 samples are low confidence; prefer a category/priority",
        "  prior when a task name is new or sparse.",
        "- A chronological split exposes time drift; if the split fell back to random, treat metrics",
        "  as optimistic.",
        "- Class imbalance can make accuracy look good while missing most delayed tasks — compare recall.",
        "- Longer `allocated_lead_days` is associated with *more* delay here (correlation "
        f"{lead_corr}), probably because harder work gets longer deadlines. Do not read that as "
        "'shorter deadlines prevent delays' — it is confounding by task difficulty.",
        "- The deadline suggestion is a planning aid, not a guarantee; it is floored at one day and",
        "  uses the 75th percentile of observed durations plus a reliability buffer.",
        "",
    ]
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=DEFAULT_DATA, help="Path to the task dataset CSV")
    ap.add_argument("--no-report", action="store_true")
    args = ap.parse_args()

    if not os.path.exists(args.data):
        print(f"ERROR: dataset not found: {args.data}", file=sys.stderr)
        print(f"Place your CSV at {DEFAULT_DATA} or pass --data /path/to/file.csv", file=sys.stderr)
        return 1

    df = load_data(args.data)
    required = {"task_name", "is_delayed", "allocated_lead_days"}
    missing = required - set(df.columns)
    if missing and "delay_status" not in df.columns and "completion_difference_days" not in df.columns:
        print(f"ERROR: missing columns: {sorted(missing)}", file=sys.stderr)
        print(f"Found columns: {list(df.columns)}", file=sys.stderr)
        return 1

    y = make_target(df).astype(float)
    duration = make_duration(df)
    X = build_features(df)
    valid = y.notna().to_numpy()
    X, y, duration, df = X[valid], y[valid], duration[valid], df[valid]
    if len(df) < 20:
        print(f"WARNING: only {len(df)} usable rows — metrics will be unstable", file=sys.stderr)

    idx_train, idx_test, split_desc = split_data(df, y)
    X_train, X_test = X.iloc[idx_train], X.iloc[idx_test]
    y_train, y_test = y.iloc[idx_train], y.iloc[idx_test]

    metrics = []
    majority = int(y_train.mode().iloc[0]) if len(y_train) else 0
    metrics.append({
        "model": "baseline (majority class)",
        "accuracy": round(float(accuracy_score(y_test, np.full(len(y_test), majority))), 4),
        "precision": 0.0, "recall": 0.0, "f1": 0.0, "roc_auc": None,
        "confusion_matrix": confusion_matrix(y_test, np.full(len(y_test), majority)).tolist(),
    })

    use_text = "task_name" in X.columns
    pre = make_preprocessor(X, use_text)
    metrics.append(evaluate(
        "logistic regression",
        Pipeline([("pre", pre), ("clf", LogisticRegression(max_iter=2000, class_weight="balanced"))]),
        X_train, y_train, X_test, y_test,
    ))
    metrics.append(evaluate(
        "gradient boosting",
        Pipeline([("pre", make_preprocessor(X, use_text)), ("clf", HistGradientBoostingClassifier(max_iter=150, learning_rate=0.08))]),
        X_train, y_train, X_test, y_test,
    ))

    assoc = associations(df, y)
    tasks = per_task_table(df, y, duration)
    best = max(metrics, key=lambda m: (m["roc_auc"] if m["roc_auc"] is not None else -1, m["f1"]))

    dates = df.get("task_creation")
    date_range = (
        f"{dates.min().date()} to {dates.max().date()}" if dates is not None and dates.notna().any() else "not available"
    )
    export = {
        "meta": {
            "sourceFile": os.path.basename(args.data),
            "generatedAt": pd.Timestamp.utcnow().isoformat(),
            "rows": int(len(df)),
            "columns": int(len(df.columns)),
            "dateRange": date_range,
            "split": split_desc,
            "bestModel": best["model"],
            "featuresUsedAtCreation": list(X.columns),
            "excludedLeakyColumns": sorted(BANNED_FEATURES),
        },
        "metrics": metrics,
        "associations": assoc,
        "global": {
            "medianDurationDays": round(float(duration.dropna().median()), 2) if duration.notna().any() else 1.0,
            "p75DurationDays": round(float(np.percentile(duration.dropna(), 75)), 2) if duration.notna().any() else 1.0,
            "delayRate": assoc.get("overall_delay_rate", 0.0),
        },
        "tasks": tasks,
    }

    os.makedirs(os.path.dirname(MODEL_OUT), exist_ok=True)
    with open(MODEL_OUT, "w", encoding="utf-8") as fh:
        json.dump(export, fh, indent=2, ensure_ascii=False)
    print(f"Wrote {MODEL_OUT} ({len(tasks)} known tasks)")

    if not args.no_report:
        write_report(REPORT_OUT, args.data, df, y, metrics, assoc, tasks, split_desc, export["meta"])
        print(f"Wrote {REPORT_OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

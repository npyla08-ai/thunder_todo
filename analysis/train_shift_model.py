#!/usr/bin/env python3
"""Train a deadline-shift predictor from the supplied Excel workbook.

Run with the Python environment that has pandas, openpyxl and scikit-learn:
    python analysis/train_shift_model.py

Only values available when a task is created become model features. The held-out
test period is never used for fitting or choosing the decision threshold.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "To-Do List DataSet.xlsx"
TRAIN_OUT = ROOT / "data" / "shift_train.csv"
TEST_OUT = ROOT / "data" / "shift_test.csv"
MODEL_OUT = ROOT / "server" / "data" / "task-shift-model.json"


def features(row: pd.Series) -> dict[str, float]:
    name = re.sub(r"\s*#\d+\b", "", str(row["Task Name"]).lower())
    words = set(re.findall(r"[a-z]{3,}", name))
    result = {
        "lead_days": float(row["allocated_lead_days"]) / 7,
        "repeated": float(str(row["is_repeated"]).strip().lower() == "yes"),
    }
    result.update({f"word={word}": 1.0 for word in words})
    return result


def metrics(y, probabilities, threshold: float) -> dict:
    predicted = (probabilities >= threshold).astype(int)
    return {
        "accuracy": round(float(accuracy_score(y, predicted)), 4),
        "precision": round(float(precision_score(y, predicted, zero_division=0)), 4),
        "recall": round(float(recall_score(y, predicted, zero_division=0)), 4),
        "f1": round(float(f1_score(y, predicted, zero_division=0)), 4),
        "rocAuc": round(float(roc_auc_score(y, probabilities)), 4),
        "confusionMatrix": confusion_matrix(y, predicted).tolist(),
    }


def main() -> None:
    data = pd.read_excel(SOURCE)
    required = {"Task Creation Date", "Task Name", "Due Date", "is_shifted", "is_repeated", "allocated_lead_days"}
    if missing := required - set(data.columns):
        raise ValueError(f"Missing required columns: {sorted(missing)}")
    data["Task Creation Date"] = pd.to_datetime(data["Task Creation Date"], errors="raise")
    data["is_shifted"] = pd.to_numeric(data["is_shifted"], errors="raise").astype(int)
    if not data["is_shifted"].isin([0, 1]).all():
        raise ValueError("is_shifted must contain only 0 and 1")
    if data[list(required)].isna().any().any():
        raise ValueError("Required training fields contain empty cells")
    data = data.sort_values(["Task Creation Date", "S.No"], kind="stable").reset_index(drop=True)

    # Keep the test period's dates entirely separate from training dates.
    test_start = data.loc[int(len(data) * 0.8), "Task Creation Date"]
    train = data[data["Task Creation Date"] < test_start].copy()
    test = data[data["Task Creation Date"] >= test_start].copy()
    validation_start = train.iloc[int(len(train) * 0.8)]["Task Creation Date"]
    fit = train[train["Task Creation Date"] < validation_start]
    validation = train[train["Task Creation Date"] >= validation_start]
    for part in (fit, validation, test):
        if part.empty or part["is_shifted"].nunique() != 2:
            raise ValueError("Each split needs examples of shifted and unshifted tasks")

    vectorizer = DictVectorizer()
    x_fit = vectorizer.fit_transform([features(row) for _, row in fit.iterrows()])
    classifier = LogisticRegression(max_iter=1000).fit(x_fit, fit["is_shifted"])
    val_prob = classifier.predict_proba(vectorizer.transform([features(row) for _, row in validation.iterrows()]))[:, 1]
    candidates = np.arange(0.20, 0.601, 0.01)
    threshold = float(max(candidates, key=lambda value: f1_score(validation["is_shifted"], val_prob >= value)))

    vectorizer = DictVectorizer()
    x_train = vectorizer.fit_transform([features(row) for _, row in train.iterrows()])
    classifier = LogisticRegression(max_iter=1000).fit(x_train, train["is_shifted"])
    test_prob = classifier.predict_proba(vectorizer.transform([features(row) for _, row in test.iterrows()]))[:, 1]
    result = metrics(test["is_shifted"], test_prob, threshold)
    baseline = round(float(1 - test["is_shifted"].mean()), 4)

    TRAIN_OUT.parent.mkdir(parents=True, exist_ok=True)
    train.to_csv(TRAIN_OUT, index=False)
    test.to_csv(TEST_OUT, index=False)
    weights = {
        name: round(float(weight), 10)
        for name, weight in zip(vectorizer.get_feature_names_out(), classifier.coef_[0])
        if abs(weight) > 1e-10
    }
    artifact = {
        "meta": {
            "sourceFile": SOURCE.name,
            "target": "is_shifted",
            "trainRows": len(train),
            "testRows": len(test),
            "trainThrough": str(train["Task Creation Date"].max().date()),
            "testFrom": str(test["Task Creation Date"].min().date()),
            "split": "chronological by creation date, roughly 80% train / 20% test",
            "thresholdSelection": "best F1 on a validation period within training data",
            "features": ["task name words", "days from creation to original due date", "is repeated"],
            "excludedAfterCreation": ["Date Shifted", "Deadline", "shift_count", "shift_days", "Shift Reason", "Date Completed", "Actual Complete Date", "is_delayed", "delay_status"],
            "baselineAccuracy": baseline,
            "testShiftRate": round(float(test["is_shifted"].mean()), 4),
            "leadDaysRange": [int(train["allocated_lead_days"].min()), int(train["allocated_lead_days"].max())],
        },
        "threshold": round(threshold, 4),
        "intercept": round(float(classifier.intercept_[0]), 10),
        "weights": weights,
        "metrics": result,
    }
    MODEL_OUT.write_text(json.dumps(artifact, indent=2) + "\n")
    print(json.dumps({"trainRows": len(train), "testRows": len(test), "threshold": artifact["threshold"], "baselineAccuracy": baseline, **result}, indent=2))


if __name__ == "__main__":
    main()

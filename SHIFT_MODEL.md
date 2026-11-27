# Predicting a deadline shift

The source is `To-Do List DataSet.xlsx` (5,000 rows). The outcome is `is_shifted`:
`1` means the original due date was shifted, and `0` means it was not.

## Split and inputs

`analysis/train_shift_model.py` sorts tasks by creation date and keeps each date
wholly on one side of the split. The first 3,990 rows are training data, and the
later 1,010 rows are untouched test data. A later period within training data is
used to select the prediction cutoff. The exported files are
`data/shift_train.csv` and `data/shift_test.csv`; the source workbook is unchanged.

The model is logistic regression. It uses words from the task name, days from
creation to the **original** due date, and whether the task repeats. The app's
weekly reminder is used as the repeat signal. Columns that describe what
happened later (shift date/count/reason, final deadline, completion dates, and
delay status) are excluded. It runs only when the user enters a future deadline.

## Held-out results

| Measure | Result |
| --- | ---: |
| Test rows | 1,010 |
| Shifted tasks in test rows | 282 |
| Accuracy | 68.81% |
| Precision for shifted tasks | 44.79% |
| Recall for shifted tasks | 50.35% |
| F1 | 47.41% |
| ROC AUC | 0.6904 |
| Always predict “no shift” accuracy | 72.08% |

The model is a planning aid. It catches some likely shifts but makes many false
alarms and misses about half of actual shifts. Its accuracy is lower than the
always-no-shift baseline because the cutoff favors detecting shifts. The
dataset's task categories and priorities are not used because the current add
form does not provide comparable values. Tasks unlike the training examples,
and deadlines outside the dataset's 3–21 day planning window, have limited
evidence. Predictions do not automatically change dates.

## Regenerate

Use Python with `pandas`, `openpyxl`, `numpy`, and `scikit-learn` installed:

```bash
python analysis/train_shift_model.py
```

This rewrites the two split CSVs and `server/data/task-shift-model.json`. Restart
the API server after retraining. The API offers
`POST /api/tasks/shift-prediction` and `GET /api/model/shift-info`.

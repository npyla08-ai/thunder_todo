# Task delay analysis

Source: `data/task_delay_dataset.csv` — 5,000 rows, 21 columns.
Observed date range: 2025-01-01 to 2025-12-31.
Evaluation split: **chronological (first 80% train, last 20% test)**.

## 1. What the dataset is about

Each row is one task with creation date, original/revised deadlines, actual completion,
priority/category/repetition attributes, and a final delay label. The modelling question is
whether signals known **at creation time** can predict if the task will finish after its
applicable (final) deadline.

## 2. What is associated with delay

Overall delay rate: **36.5%**.

- `allocated_lead_days` vs delay correlation: **0.5959** (negative means more lead time helps).
- Priority: `Low` 74% (n=1252), `Medium` 33% (n=2276), `High` 13% (n=1081), `Urgent` 1% (n=391)
- Category: `Software Engineering` 39% (n=619), `Product Design` 38% (n=605), `DevOps & Infrastructure` 37% (n=647), `Marketing & Communications` 37% (n=606), `Operations` 37% (n=618), `Finance & Compliance` 37% (n=640), `Quality Assurance` 36% (n=613), `Data Engineering` 32% (n=652)
- Repetition: `None` 58% (n=2723), `Monthly` 21% (n=371), `Bi-weekly` 19% (n=390), `Weekly` 9% (n=783), `Daily` 4% (n=733)
- Lead-time buckets: `(14.0, 30.0]` 89% (n=755), `(7.0, 14.0]` 42% (n=2213), `(3.0, 7.0]` 11% (n=1933), `(1.0, 3.0]` 0% (n=99)

Descriptive only (these happen **after** the deadline decision and must not be model inputs):
- Shift count: `0` 32% (n=3663), `1` 49% (n=1157), `2` 43% (n=180)
- Shift reason: `Client Feedback` 49% (n=284), `Dependency Block` 44% (n=254), `None` 32% (n=3663), `Resource Reallocation` 46% (n=238), `Scope Expansion` 49% (n=296), `Technical Roadblock` 52% (n=265)

## 3. Model evaluation

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC |
|---|---|---|---|---|---|
| baseline (majority class) | 0.641 | 0.000 | 0.000 | 0.000 | n/a |
| logistic regression | 0.859 | 0.793 | 0.822 | 0.807 | 0.9395 |
| gradient boosting | 0.843 | 0.866 | 0.666 | 0.753 | 0.9295 |

Best model by ROC-AUC/F1: **logistic regression** (confusion matrix `[[564, 77], [64, 295]]`).
Known tasks in the exported lookup: **100**.

## 4. Where the model can mislead

- `completion_difference_days`, `actual_duration_days`, `date_completed`, `delay_status`,
  `shift_count`/`shift_days`/`is_shifted`/`shift_reason` and the final `deadline` all encode
  the outcome. Using them as predictors would give near-perfect but useless results.
- The label is defined against the **final** deadline, so a task whose deadline was shifted
  and then met on time is *not* delayed even though it was originally late — this can hide risk.
- Per-task estimates with fewer than 3 samples are low confidence; prefer a category/priority
  prior when a task name is new or sparse.
- A chronological split exposes time drift; if the split fell back to random, treat metrics
  as optimistic.
- Class imbalance can make accuracy look good while missing most delayed tasks — compare recall.
- Longer `allocated_lead_days` is associated with *more* delay here (correlation 0.5959), probably because harder work gets longer deadlines. Do not read that as 'shorter deadlines prevent delays' — it is confounding by task difficulty.
- The deadline suggestion is a planning aid, not a guarantee; it is floored at one day and
  uses the 75th percentile of observed durations plus a reliability buffer.

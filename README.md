# Todo — React app with deadlines, timers & archive

A React + Vite frontend with a small Express backend for real accounts.

## Features

- **Sign up / Login** with an email address **or** a mobile number + your own password
- Hashed passwords (scrypt) and per-user personal tasks — each account only sees
  its own personal tasks
- **Clickable navigation** between four views, via the tabs or the summary cards:
  **My Tasks**, **Attention Needed**, **Team / Shared**, **Archive**. The Attention
  tab is always reachable and shows an empty state when nothing is overdue
- Add tasks with an **optional deadline** (date & time)
- Every task has its own live timer:
  - deadline set → counts **down** (`⏳ 01:23:45 left`)
  - no deadline → counts **up** (`⏱ 00:12:34`)
- When a deadline passes, the task stays in the main list **and** appears in the red
  **Attention Needed** section, with a toast + browser notification (if enabled)
- Complete a task → it's archived with creation date, completion date, total time
  taken, its deadline and whether it was on time or late
- **Progress tracking** on every active task: drag the slider and click **Update**
  to record a `% + date/time` line. Progress can only go up — values below your
  last entry are refused. Repeating the same percentage is refused with a warning
  ("No progress updated"), and 0% is never recorded. The history is kept with the
  task and shown read-only in the archive
- **Notes** on every active task: add steps you've completed, edit any note in
  place, or delete notes individually. Notes are kept with the task and shown
  read-only in the archive
- Edit tasks (text and deadline) anytime; delete with confirmation
- `Clear all` for the archive (removes only archived tasks you own)
- **Deadline intelligence**: two signals are combined.
  1. Your own history: task names/deadlines are remembered, including missed ones.
     Re-adding the same task with the same deadline warns and suggests a longer one.
  2. A trained model from the 5,000-row task dataset (`data/task_delay_dataset.csv`):
     if the task you add appears in that dataset, the app predicts its delay risk and
     suggests a deadline from the observed duration of similar tasks — even the
     first time you add it. See `ANALYSIS.md` for the study and evaluation.
  Either way you can accept the suggestion, keep the entered date, or pick any later
  date manually. Earlier dates are rejected
- **Date-shift prediction**: while adding a task with a deadline, the app uses
  the supplied Excel dataset to estimate whether the original due date may be
  shifted. The data is split by creation date into training and test periods.
  See `SHIFT_MODEL.md` for inputs, results, and limitations.

## Team / shared tasks

- The **Team / Shared** tab is kept separate from your personal tasks
- Create a shared task with an optional deadline and optionally invite a teammate
  right away, or invite later from the task card
- Invite by the teammate's **account email or mobile number** — the invite appears
  in their account (Team tab, badge count, banner on My Tasks and a toast) where
  they can **Accept** or **Decline**
- Once a member accepts, the shared task appears in their Team list. Members can
  update progress, add notes and mark the task complete. Every progress entry and
  note shows **who added it**, and edits show who edited it
- **Only the owner** can edit the task (text/deadline), delete it, invite people,
  or edit/delete notes — the server rejects member attempts with `403`
- Completed shared tasks appear in everyone's Archive (read-only); members can't
  delete a shared task owned by a teammate


## Run it

```bash
npm install
npm run dev
```

Then open **http://localhost:5173**

- Frontend (Vite dev server): http://localhost:5173
- Backend API (Express): http://localhost:3001

### Login animation

Thor is the default login scene. To restore the original Thanos snap, set
`VITE_LOGIN_SCENE=thanos` in `.env.local` and restart Vite (or rebuild for
production). Remove that setting to switch back to Thor.

## Production-style run

```bash
npm start        # builds the frontend and serves everything on http://localhost:3001
```

## Regenerating the dataset model

```bash
# 1. Extract the clean CSV from the Google Sheets PDF (fixes clipped cells)
python3 analysis/extract_pdf_dataset.py \
  --pdf "/Users/nikhilbadhireddy/Documents/Hackthon/To-Do List DataSet - Google Sheets.pdf"

# 2. Run the analysis, train/evaluate the models, export per-task advice
python3 analysis/task_delay_analysis.py --data data/task_delay_dataset.csv
```

This writes `server/data/task-delay-model.json` (read by the API) and `ANALYSIS.md`.
The API exposes `GET /api/model/info` for the training metadata and metrics.

## Where data lives

Accounts, sessions, tasks and team invites are stored in `server/data/db.json`.
The trained delay model lives in `server/data/task-delay-model.json`.
Delete the app data file to reset accounts/tasks/invites without losing the model.

> Note: this is a local app for personal use. Password hashing is real (scrypt),
> but there is no email verification, rate limiting or HTTPS — don't expose the
> server to the public internet as-is.

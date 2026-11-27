import { useState } from "react";
import { formatDate, formatDuration, toLocalInputValue } from "../format.js";
import { CalendarIcon, CheckIcon, ClockIcon, RotateCcwIcon, TimerIcon } from "./Icons.jsx";

export default function RevertTaskModal({ task, onClose, onRevert }) {
  const [text, setText] = useState(() => task.text || "");
  const [deadline, setDeadline] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const completedAt = task.completedAt ?? task.createdAt;
  const timeTaken = completedAt - task.createdAt;

  function setQuickDate(offsetDays, hour = 18, minute = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    d.setHours(hour, minute, 0, 0);
    setDeadline(toLocalInputValue(d.getTime()));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!text.trim()) {
      setErrorMsg("Task text cannot be empty.");
      return;
    }
    setBusy(true);
    setErrorMsg("");
    try {
      const chosenDeadlineMs = deadline ? new Date(deadline).getTime() : null;
      await onRevert({
        text: text.trim(),
        deadline: chosenDeadlineMs && Number.isFinite(chosenDeadlineMs) ? chosenDeadlineMs : null
      });
    } catch (err) {
      setErrorMsg(err.message || "Failed to revert task. Please try again.");
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={e => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="modal revert-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Revert and Re-add Task"
      >
        <div className="revert-modal-head">
          <span className="revert-modal-icon" aria-hidden="true">
            <RotateCcwIcon />
          </span>
          <div>
            <h3>Revert &amp; Re-add Task</h3>
            <p className="revert-modal-sub">
              Add this task back to your active list with a new deadline.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="deadline-alert-banner" style={{ background: "rgba(239, 68, 68, 0.15)", borderColor: "var(--red)", marginBottom: "1rem" }}>
            <span className="deadline-alert-icon" aria-hidden="true">⚠️</span>
            <p className="deadline-alert-text"><strong>{errorMsg}</strong></p>
          </div>
        )}

        {/* Original Task Summary Card */}
        <div className="revert-original-card">
          <div className="revert-original-label">Archived Record Details:</div>
          <div className="revert-original-title">{task.text}</div>
          <div className="revert-meta-row">
            <span className="chip chip-completed">
              <CheckIcon /> Completed {formatDate(completedAt)}
            </span>
            <span className="chip chip-dur">
              <TimerIcon /> Took {formatDuration(timeTaken)}
            </span>
            {task.deadline && (
              <span className="chip">
                <CalendarIcon /> Was due {formatDate(task.deadline)}
              </span>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="revert-form">
          <label className="field">
            <span>Task Title</span>
            <input
              type="text"
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder="e.g. Write quarterly review..."
              maxLength={300}
              required
            />
          </label>

          <label className="field">
            <span>New Deadline / End Date (optional)</span>
            <input
              type="datetime-local"
              value={deadline}
              onChange={e => setDeadline(e.target.value)}
            />
          </label>

          {/* Quick Date Shortcuts */}
          <div className="revert-quick-dates" aria-label="Quick deadline presets">
            <span style={{ fontSize: "12px", color: "var(--muted)", alignSelf: "center", marginRight: "4px" }}>
              Quick Presets:
            </span>
            <button type="button" className="btn-date-pill" onClick={() => setQuickDate(0, 23, 59)}>
              Today End-of-Day
            </button>
            <button type="button" className="btn-date-pill" onClick={() => setQuickDate(1, 18, 0)}>
              Tomorrow 6 PM
            </button>
            <button type="button" className="btn-date-pill" onClick={() => setQuickDate(3, 18, 0)}>
              +3 Days
            </button>
            <button type="button" className="btn-date-pill" onClick={() => setQuickDate(7, 18, 0)}>
              +1 Week
            </button>
            {deadline && (
              <button type="button" className="btn-date-pill" onClick={() => setDeadline("")} style={{ color: "var(--red)" }}>
                Clear
              </button>
            )}
          </div>

          <div className="revert-archive-notice">
            <span aria-hidden="true">📋</span>
            <span>
              <strong>Archived copy is preserved:</strong> Your previous completion record, duration, and notes will remain safely in the Archive tab for your history.
            </span>
          </div>

          <div className="modal-actions" style={{ marginTop: "20px" }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Reverting..." : "↺ Revert & Add as New Task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

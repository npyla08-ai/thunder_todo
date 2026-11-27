import { useState } from "react";
import { formatDate } from "../format.js";

export default function ProgressNoteModal({
  task,
  targetPercent,
  lastPercent,
  isShared,
  onClose,
  onConfirm
}) {
  const [noteText, setNoteText] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const existingNotes = Array.isArray(task?.notes) ? task.notes : [];
  const diffPercent = targetPercent - lastPercent;

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = noteText.trim();
    if (isShared && !trimmed) {
      setErrorMsg("Please add a note describing what was completed for this update.");
      return;
    }

    setBusy(true);
    setErrorMsg("");
    try {
      const ok = await onConfirm(trimmed);
      if (ok !== false) {
        onClose();
      }
    } catch (err) {
      setErrorMsg(err.message || "Failed to update progress. Please try again.");
    } finally {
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
        className="modal progress-note-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Update progress to ${targetPercent}%`}
      >
        <div className="progress-modal-head">
          <span className="progress-modal-icon" aria-hidden="true">
            📈
          </span>
          <div>
            <h3>{`Update Progress · ${targetPercent}%`}</h3>
            <p className="progress-modal-sub">
              {isShared ? "👥 Shared task" : "Personal task"}: <strong>{task.text}</strong>
            </p>
          </div>
        </div>

        <div className="progress-diff-card">
          <div className="progress-diff-metric">
            <span className="progress-diff-label">Previous</span>
            <span className="progress-diff-val">{lastPercent}%</span>
          </div>
          <span className="progress-diff-arrow" aria-hidden="true">➜</span>
          <div className="progress-diff-metric">
            <span className="progress-diff-label">New Progress</span>
            <span className="progress-diff-val highlight">{targetPercent}%</span>
          </div>
          <span className="progress-diff-delta">+{diffPercent}%</span>
        </div>

        <div className="progress-modal-info">
          {isShared ? (
            <>ℹ️ <strong>Note required:</strong> Describe what was completed for this shared task milestone.</>
          ) : (
            <>ℹ️ <strong>Note optional:</strong> Add a short update about this task, or save the percentage alone.</>
          )}
        </div>

        {existingNotes.length > 0 && (
          <div className="progress-prev-notes">
            <span className="progress-prev-notes-title">
              📜 Previous notes ({existingNotes.length}):
            </span>
            <ul className="progress-prev-notes-list">
              {existingNotes.map((n, idx) => (
                <li key={n.id || idx} className="progress-prev-note-item">
                  <span className="progress-prev-note-text">“{n.text}”</span>
                  <span className="progress-prev-note-meta">
                    {n.by ? `${n.by} · ` : ""}
                    {formatDate(n.createdAt)}
                    {n.progressPercent ? ` · at ${n.progressPercent}%` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <form onSubmit={handleSubmit} className="progress-modal-form">
          <label className="field">
            <span className="progress-note-input-label">
              What did you complete for this update? {isShared && <strong className="required-star">*</strong>}
            </span>
            <textarea
              className="progress-modal-textarea"
              value={noteText}
              onChange={e => {
                setNoteText(e.target.value);
                if (errorMsg) setErrorMsg("");
              }}
              placeholder="e.g. Finished the UI components, wrote API integration, fixed bugs..."
              maxLength={300}
              rows={3}
              autoFocus
              required={isShared}
              aria-label="Note for this progress update"
            />
            <span className="char-count">{noteText.length} / 300</span>
          </label>

          {errorMsg && (
            <div className="modal-error" role="alert">
              ⚠️ {errorMsg}
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onClose}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy || (isShared && !noteText.trim())}
            >
              {busy ? "Saving…" : `Update to ${targetPercent}%${noteText.trim() ? " & Add Note" : ""}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

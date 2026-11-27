import { useEffect, useRef, useState } from "react";
import { formatDate, formatStopwatch, toLocalInputValue } from "../format.js";
import { CheckIcon, PencilIcon, TrashIcon, ClockIcon, CalendarIcon, AlertIcon, TimerIcon } from "./Icons.jsx";
import ProgressNoteModal from "./ProgressNoteModal.jsx";

export default function TaskCard({
  task,
  now,
  editing,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onComplete,
  onDelete,
  onUpdateProgress,
  onEditNote,
  onDeleteNote,
  onInvite,
  canEdit = true,
  canDelete = true,
  canModifyNotes = true,
  highlighted = false
}) {
  const progress = Array.isArray(task.progress) ? task.progress : [];
  const notes = Array.isArray(task.notes) ? task.notes : [];
  const members = Array.isArray(task.members) ? task.members : [];
  const lastPercent = progress.length ? progress[progress.length - 1].percent : 0;
  const isShared = Boolean(task.team);

  const [text, setText] = useState(task.text);
  const [deadline, setDeadline] = useState(task.deadline ? toLocalInputValue(task.deadline) : "");
  const [draft, setDraft] = useState(lastPercent);
  const [progressBusy, setProgressBusy] = useState(false);
  const [inviteId, setInviteId] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);

  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editNoteText, setEditNoteText] = useState("");
  const [noteEditBusy, setNoteEditBusy] = useState(false);
  const inputRef = useRef(null);
  const logRef = useRef(null);

  useEffect(() => {
    if (editing) {
      setText(task.text);
      setDeadline(task.deadline ? toLocalInputValue(task.deadline) : "");
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [editing, task.text, task.deadline]);

  // Keep the slider in sync with the latest recorded percentage.
  useEffect(() => {
    setDraft(lastPercent);
  }, [lastPercent]);

  // Bring the newest history line into view when the log grows.
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [progress.length]);

  if (editing) {
    return (
      <li className="task editing">
        <form
          className="edit-form"
          onSubmit={e => {
            e.preventDefault();
            const value = text.trim();
            if (value) onSaveEdit(value, deadline);
          }}
        >
          <input
            ref={inputRef}
            className="edit-text"
            value={text}
            onChange={e => setText(e.target.value)}
            maxLength={300}
            required
            aria-label="Edit task"
          />
          <input
            type="datetime-local"
            className="edit-deadline"
            value={deadline}
            onChange={e => setDeadline(e.target.value)}
            aria-label="Edit deadline (optional)"
            title="Deadline (optional)"
          />
          <button type="submit" className="btn-icon btn-save" title="Save changes" aria-label="Save changes">
            <CheckIcon />
          </button>
          <button type="button" className="btn-icon btn-cancel" title="Cancel" aria-label="Cancel editing" onClick={onCancelEdit}>
            ✕
          </button>
        </form>
      </li>
    );
  }

  const overdue = Boolean(task.deadline && task.deadline <= now);

  async function submitProgress() {
    if (draft <= lastPercent || draft <= 0) {
      await onUpdateProgress(task.id, draft);
      return;
    }
    setShowProgressModal(true);
  }

  async function handleModalConfirm(note) {
    setProgressBusy(true);
    try {
      const ok = await onUpdateProgress(task.id, draft, note);
      return ok;
    } finally {
      setProgressBusy(false);
    }
  }

  async function submitNoteEdit(e, noteId) {
    e.preventDefault();
    const value = editNoteText.trim();
    if (!value || !onEditNote) return;
    setNoteEditBusy(true);
    try {
      const ok = await onEditNote(task.id, noteId, value);
      if (ok !== false) {
        setEditingNoteId(null);
        setEditNoteText("");
      }
    } finally {
      setNoteEditBusy(false);
    }
  }

  function startEditNote(note) {
    setEditingNoteId(note.id);
    setEditNoteText(note.text);
  }

  function cancelEditNote() {
    setEditingNoteId(null);
    setEditNoteText("");
  }

  async function submitInvite(e) {
    e.preventDefault();
    const value = inviteId.trim();
    if (!value) return;
    setInviteBusy(true);
    try {
      const ok = await onInvite(task.id, value);
      if (ok) setInviteId("");
    } finally {
      setInviteBusy(false);
    }
  }

  return (
    <li
      id={`task-${task.id}`}
      className={`task${overdue ? " overdue" : ""}${highlighted ? " task-highlight-pulse" : ""}`}
    >
      <button type="button" className="btn-check" title="Mark as done" aria-label="Mark as done" onClick={onComplete}>
        <CheckIcon />
      </button>

      <div className="task-body">
        <div className="task-text">{task.text}</div>
        <div className="task-meta">
          <span className="chip">
            <ClockIcon /> Created {formatDate(task.createdAt)}
          </span>
          {task.deadline && (
            <span className="chip">
              <CalendarIcon /> Due {formatDate(task.deadline)}
            </span>
          )}
          {task.reminderTime && task.repeatDays?.length > 0 && (
            <span className="chip chip-timer">🔔 Weekly {task.repeatDays.map(day => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day]).join(", ")} at {task.reminderTime}</span>
          )}
          {task.deadline ? (
            overdue ? (
              <span className="chip chip-danger">
                <AlertIcon /> Overdue by {formatStopwatch(now - task.deadline)}
              </span>
            ) : (
              <span className="chip chip-timer">
                <TimerIcon /> {formatStopwatch(task.deadline - now)} left
              </span>
            )
          ) : null}
          {isShared && (
            <span className={`chip ${task.role === "owner" ? "chip-shared" : "chip-member"}`}>
              👥 {task.role === "owner" ? "Shared by you" : `Shared by ${task.owner?.name || "a teammate"}`}
            </span>
          )}
        </div>
      </div>

      <div className="task-actions">
        {canEdit && (
          <button type="button" className="btn-icon" title="Edit task" aria-label="Edit task" onClick={onStartEdit}>
            <PencilIcon />
          </button>
        )}
        {canDelete && (
          <button type="button" className="btn-icon btn-del" title="Delete task" aria-label="Delete task" onClick={onDelete}>
            <TrashIcon />
          </button>
        )}
      </div>

      {isShared && (
        <div className="task-share">
          <div className="share-line">
            <span className="share-badge">👥 Team task</span>
            {task.role === "owner" ? (
              <span className="share-text">You're the owner — only you can edit or delete it.</span>
            ) : (
              <span className="share-text">You can update progress, add notes and complete it.</span>
            )}
            {members.length > 0 && (
              <span className="share-members">
                {members.map(m => (
                  <span key={m.id} className={`member-pill${m.status === "pending" ? " pending" : ""}`}>
                    {m.name}
                    {m.status === "pending" ? " · invited" : ""}
                  </span>
                ))}
              </span>
            )}
          </div>

          {task.role === "owner" && (
            <form className="invite-form" onSubmit={submitInvite}>
              <input
                className="note-input"
                value={inviteId}
                onChange={e => setInviteId(e.target.value)}
                placeholder="Invite a teammate by email or mobile number…"
                maxLength={200}
                aria-label="Invite teammate by email or mobile number"
              />
              <button type="submit" className="btn btn-small" disabled={inviteBusy || !inviteId.trim()}>
                {inviteBusy ? "Inviting…" : "＋ Invite"}
              </button>
            </form>
          )}
        </div>
      )}

      <div className="task-progress">
        <div className="progress-head">
          <span className="progress-label">Progress</span>
          <span className="progress-value">{draft}%</span>
        </div>

        <div className="progress-controls">
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={draft}
            onChange={e => setDraft(Math.max(lastPercent, Number(e.target.value)))}
            title={
              lastPercent > 0 ? `Progress can't go below your last entry (${lastPercent}%)` : "Drag to set progress"
            }
            aria-label={`Progress for ${task.text}`}
          />
          <button
            type="button"
            className="btn btn-small progress-update"
            onClick={submitProgress}
            disabled={progressBusy}
          >
            {progressBusy ? "Saving…" : "Update"}
          </button>
        </div>

        {progress.length > 0 && (
          <div className="progress-history-wrap">
            <span className="progress-history-label">
              {isShared ? `📜 Milestone Updates & Notes (${progress.length}):` : `Progress history (${progress.length}):`}
            </span>
            <ul className="progress-log" ref={logRef} aria-label="Progress history">
              {progress.map((p, i) => (
                <li className="progress-entry" key={`${p.at}-${i}`}>
                  <span className="progress-entry-dot" aria-hidden="true" />
                  <strong>{p.percent}%</strong>
                  {p.by && isShared && <span className="progress-entry-by">{p.by}</span>}
                  {p.note && !notes.some(n => n.progressPercent === p.percent && n.text === p.note) && (
                    <span className="progress-entry-note">“{p.note}”</span>
                  )}
                  <span className="progress-entry-time">{formatDate(p.at)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {notes.length > 0 && (
        <div className="task-notes">
          <div className="notes-head">
            <span className="progress-label">{isShared ? "Shared task notes" : "Notes"}</span>
            {notes.length > 0 && <span className="notes-count">{notes.length}</span>}
          </div>

          {notes.length > 0 && (
            <ul className="note-list" aria-label="Task notes">
              {notes.map(note => (
                <li className="note-item" key={note.id}>
                  {editingNoteId === note.id ? (
                    <form className="note-edit-form" onSubmit={e => submitNoteEdit(e, note.id)}>
                      <input
                        className="note-input"
                        value={editNoteText}
                        onChange={e => setEditNoteText(e.target.value)}
                        maxLength={200}
                        required
                        aria-label="Edit note"
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="btn-icon btn-save"
                        disabled={noteEditBusy || !editNoteText.trim()}
                        title="Save note"
                        aria-label="Save note"
                      >
                        <CheckIcon />
                      </button>
                      <button
                        type="button"
                        className="btn-icon btn-cancel"
                        onClick={cancelEditNote}
                        title="Cancel"
                        aria-label="Cancel editing note"
                      >
                        ✕
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="note-body">
                        <span className="note-text">
                          {isShared && note.progressPercent != null && <strong>{note.progressPercent}% · </strong>}
                          {note.text}
                        </span>
                        <span className="note-time">
                          {isShared && note.by && <>{note.by} · </>}
                          {formatDate(note.updatedAt || note.createdAt)}
                          {note.updatedAt ? " · edited" : ""}
                        </span>
                      </div>
                      {canModifyNotes && (
                        <div className="note-actions">
                          {onEditNote && (
                            <button
                              type="button"
                              className="btn-icon"
                              title="Edit note"
                              aria-label="Edit note"
                              onClick={() => startEditNote(note)}
                            >
                              <PencilIcon />
                            </button>
                          )}
                          {onDeleteNote && (
                            <button
                              type="button"
                              className="btn-icon btn-del"
                              title="Delete note"
                              aria-label="Delete note"
                              onClick={() => onDeleteNote(task.id, note.id)}
                            >
                              <TrashIcon />
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {showProgressModal && (
        <ProgressNoteModal
          task={task}
          targetPercent={draft}
          lastPercent={lastPercent}
          isShared={isShared}
          onClose={() => setShowProgressModal(false)}
          onConfirm={handleModalConfirm}
        />
      )}
    </li>
  );
}

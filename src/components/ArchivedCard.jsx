import { formatDate, formatDuration } from "../format.js";
import { CalendarIcon, CheckIcon, ClockIcon, RotateCcwIcon, TimerIcon, TrashIcon } from "./Icons.jsx";

export default function ArchivedCard({ task, onRevert, onDelete, canDelete = true, highlighted = false }) {
  const completedAt = task.completedAt ?? task.createdAt;
  const late = Boolean(task.deadline && completedAt > task.deadline);
  const progress = Array.isArray(task.progress) ? task.progress : [];
  const notes = Array.isArray(task.notes) ? task.notes : [];

  return (
    <li id={`task-${task.id}`} className={`task task-archived${highlighted ? " task-highlight-pulse" : ""}`}>
      <span className="done-badge" title="Completed">
        <CheckIcon />
      </span>

      <div className="task-body">
        <div className="task-text">{task.text}</div>
        <div className="task-meta">
          <span className="chip">
            <ClockIcon /> Created {formatDate(task.createdAt)}
          </span>
          <span className="chip chip-completed">
            <CheckIcon /> Completed {formatDate(completedAt)}
          </span>
          <span className="chip chip-dur">
            <TimerIcon /> Time taken {formatDuration(completedAt - task.createdAt)}
          </span>
          {task.deadline && (
            <span className="chip">
              <CalendarIcon /> Due {formatDate(task.deadline)}
            </span>
          )}
          {task.deadline &&
            (late ? (
              <span className="chip chip-danger">⏰ Late by {formatDuration(completedAt - task.deadline)}</span>
            ) : (
              <span className="chip chip-completed">On time</span>
            ))}
          {task.team && (
            <span className={`chip ${task.role === "owner" ? "chip-shared" : "chip-member"}`}>
              👥 {task.role === "owner" ? "Shared by you" : `Shared by ${task.owner?.name || "a teammate"}`}
            </span>
          )}
        </div>

        {progress.length > 0 && (
          <div className="task-progress archived-progress">
            <div className="progress-head">
              <span className="progress-label">Progress history</span>
              <span className="progress-value">{progress[progress.length - 1].percent}%</span>
            </div>
            <ul className="progress-log" aria-label="Progress history">
              {progress.map((p, i) => (
                <li className="progress-entry" key={`${p.at}-${i}`}>
                  <span className="progress-entry-dot" aria-hidden="true" />
                  <strong>{p.percent}%</strong>
                  {p.by && <span className="progress-entry-by">{p.by}</span>}
                  {p.note && <span className="progress-entry-note">“{p.note}”</span>}
                  <span className="progress-entry-time">{formatDate(p.at)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {notes.length > 0 && (
          <div className="task-notes archived-notes">
            <div className="notes-head">
              <span className="progress-label">Notes</span>
              <span className="notes-count">{notes.length}</span>
            </div>
            <ul className="note-list" aria-label="Task notes">
              {notes.map(note => (
                <li className="note-item" key={note.id}>
                  <div className="note-body">
                    <div className="note-text-line">
                      {note.progressPercent != null && (
                        <span className="note-percent-badge">{note.progressPercent}% milestone</span>
                      )}
                      <span className="note-text">{note.text}</span>
                    </div>
                    <span className="note-time">
                      {note.by && <strong className="note-by">{note.by}</strong>}
                      {note.by ? " · " : ""}
                      {formatDate(note.updatedAt || note.createdAt)}
                      {note.updatedAt ? ` · edited${note.updatedBy ? ` by ${note.updatedBy}` : ""}` : ""}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="task-actions">
        {onRevert && (
          <button
            type="button"
            className="btn btn-secondary btn-small btn-revert-action"
            title="Revert & re-add as new task with updated deadline"
            aria-label="Revert and re-add as new task"
            onClick={onRevert}
          >
            <RotateCcwIcon style={{ width: 14, height: 14, marginRight: 5 }} />
            <span>Revert as New</span>
          </button>
        )}
        {canDelete && (
          <button type="button" className="btn-icon btn-del" title="Delete archived task" aria-label="Delete archived task" onClick={onDelete}>
            <TrashIcon />
          </button>
        )}
      </div>
    </li>
  );
}

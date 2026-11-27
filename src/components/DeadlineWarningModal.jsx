import { useState } from "react";
import { formatDate, formatDuration, toLocalInputValue } from "../format.js";

export default function DeadlineWarningModal({ warning, onCancel, onConfirm }) {
  const [chosen, setChosen] = useState(() => toLocalInputValue(warning.suggestedDeadline || Date.now() + 3600000));
  const isDataset = warning.source === "dataset";
  const evidence = isDataset ? warning : warning.dataset;
  const risk = Math.round((evidence?.delayRate ?? 0) * 100);

  // datetime-local is minute-precise, so compare at minute precision
  const chosenMs = new Date(chosen).getTime();
  const originalMinute = warning.originalDeadline ? Math.floor(warning.originalDeadline / 60000) * 60000 : 0;
  const chosenMinute = Number.isFinite(chosenMs) ? Math.floor(chosenMs / 60000) * 60000 : NaN;
  const tooEarly = !Number.isFinite(chosenMinute) || (originalMinute > 0 && chosenMinute < originalMinute);

  const activeTasks = warning.workload?.activeTasks || [];
  const overdueCount = warning.workload?.overdueCount || 0;
  const activeCount = warning.workload?.activeCount || 0;
  const allowance = warning.workload?.allowance || 0;
  const enteredLead = warning.originalDeadline ? Math.max(0, warning.originalDeadline - Date.now()) : 0;

  return (
    <div
      className="modal-backdrop deadline-backdrop"
      onClick={e => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        className="modal deadline-modal"
        role="alertdialog"
        aria-modal="true"
        aria-label="Smart Deadline Advisor"
      >
        <div className="deadline-modal-head">
          <span className="deadline-modal-icon" aria-hidden="true">🧠</span>
          <div>
            <h3>Deadline Looks Too Short</h3>
            <p className="deadline-modal-sub">
              Smart task intelligence & workload advisor
            </p>
          </div>
        </div>

        {/* Primary prompt feedback */}
        <div className="deadline-alert-banner">
          <span className="deadline-alert-icon" aria-hidden="true">⚠️</span>
          <p className="deadline-alert-text">
            <strong>The deadline you chose is very short based on your past history, so try to increase the deadline.</strong>
          </p>
        </div>

        {/* Past History Evidence */}
        <div className="deadline-evidence-card">
          <h4>Past History Analysis</h4>
          {warning.reasonType === "missed_before" && (
            <p className="deadline-evidence-text">
              In the past, you were unable to finish <strong>“{warning.text}”</strong> within{" "}
              <strong>{warning.pastMissedLead ? formatDuration(warning.pastMissedLead) : "the allotted time"}</strong>
              {warning.missedCount > 1 ? ` (${warning.missedCount} missed attempts)` : ""}.
              Choosing the same or a shorter deadline will likely result in another delay.
            </p>
          )}

          {warning.reasonType === "took_longer" && (
            <p className="deadline-evidence-text">
              In the past, you took an average of <strong>{formatDuration(warning.typicalDuration)}</strong> to finish{" "}
              <strong>“{warning.text}”</strong> ({warning.completedCount} recorded completion{warning.completedCount > 1 ? "s" : ""}).
              Your entered deadline of <strong>{formatDuration(enteredLead)}</strong> is less than your actual completion time.
            </p>
          )}

          {warning.reasonType === "same_or_lesser_deadline" && (
            <p className="deadline-evidence-text">
              In the past, you planned <strong>{warning.pastMissedLead ? formatDuration(warning.pastMissedLead) : formatDuration(warning.baseNeeded)}</strong> for{" "}
              <strong>“{warning.text}”</strong>. Your entered deadline of <strong>{formatDuration(enteredLead)}</strong> is less than or equal to what you planned previously.
            </p>
          )}

          {warning.reasonType === "both" && (
            <div className="deadline-evidence-text">
              <p>
                In the past, you took an average of <strong>{formatDuration(warning.typicalDuration)}</strong> to complete this task,
                and also missed an earlier deadline of <strong>{warning.pastMissedLead ? formatDuration(warning.pastMissedLead) : "shorter duration"}</strong> ({warning.missedCount} time{warning.missedCount > 1 ? "s" : ""}).
              </p>
            </div>
          )}

          {warning.reasonType === "workload_conflict" && (
            <p className="deadline-evidence-text">
              You previously took ~<strong>{formatDuration(warning.typicalDuration || warning.baseNeeded)}</strong> on this task.
              Given your currently active tasks, this deadline does not leave enough room to finish.
            </p>
          )}

          {isDataset && evidence && (
            <p className="deadline-evidence-text">
              Benchmark records for <strong>“{evidence.taskName || warning.text}”</strong> show a <strong>{risk}%</strong> delay rate across{" "}
              <strong>{evidence.samples}</strong> tasks, typically needing at least <strong>{evidence.recommendedLeadDays} days</strong>.
            </p>
          )}
        </div>

        {/* Present Workload Analysis */}
        <div className="deadline-workload-card">
          <div className="deadline-workload-header">
            <h4>Present Tasks & Workload ({activeCount} active)</h4>
            {overdueCount > 0 && (
              <span className="badge-overdue">{overdueCount} overdue</span>
            )}
          </div>
          <p className="deadline-workload-sub">
            We reviewed all the tasks you currently have at present to avoid scheduling conflicts:
          </p>

          {activeTasks.length > 0 ? (
            <ul className="deadline-task-list">
              {activeTasks.slice(0, 4).map(task => (
                <li key={task.id} className="deadline-task-item">
                  <span className="deadline-task-name" title={task.text}>
                    {task.team ? "👥 " : ""}{task.text}
                  </span>
                  <span className="deadline-task-meta">
                    {task.isOverdue ? (
                      <span className="tag-overdue">Overdue</span>
                    ) : task.deadline ? (
                      <span className="tag-due">Due {formatDate(task.deadline)}</span>
                    ) : (
                      <span className="tag-nodl">No deadline</span>
                    )}
                    {task.progressPercent > 0 && (
                      <span className="tag-progress">{task.progressPercent}%</span>
                    )}
                  </span>
                </li>
              ))}
              {activeTasks.length > 4 && (
                <li className="deadline-task-more">
                  +{activeTasks.length - 4} more active task{activeTasks.length - 4 > 1 ? "s" : ""}
                </li>
              )}
            </ul>
          ) : (
            <p className="deadline-no-active">No other active tasks at present.</p>
          )}

          {allowance > 0 && (
            <div className="deadline-allowance-note">
              <span>⏱️ Workload buffer added:</span>
              <strong>+{formatDuration(allowance)}</strong>
            </div>
          )}
        </div>

        {/* Suggested Best Date */}
        <div className="deadline-suggestion">
          <div>
            <span className="deadline-suggestion-label">🌟 Recommended Best Deadline</span>
            <strong className="deadline-suggestion-date">{formatDate(warning.suggestedDeadline)}</strong>
            <p className="deadline-suggestion-reason">
              Accounts for ~{formatDuration(warning.baseNeeded)} task time + {formatDuration(allowance)} buffer for current tasks.
            </p>
          </div>
        </div>

        {/* Choose Date Input */}
        <label className="field deadline-choose">
          <span>Choose a deadline (the original date or any later date):</span>
          <input
            type="datetime-local"
            value={chosen}
            min={warning.originalDeadline ? toLocalInputValue(warning.originalDeadline) : undefined}
            onChange={e => setChosen(e.target.value)}
            aria-label="Choose a new deadline"
          />
        </label>

        {/* Quick Action Buttons */}
        <div className="deadline-quick">
          <button
            type="button"
            className="btn btn-primary btn-small"
            onClick={() => setChosen(toLocalInputValue(warning.suggestedDeadline))}
          >
            ✨ Use Recommended Date
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={() => setChosen(toLocalInputValue(warning.originalDeadline || Date.now()))}
          >
            Keep Original Deadline
          </button>
        </div>

        {tooEarly && (
          <p className="deadline-error">Please pick the original deadline or a date after it.</p>
        )}

        {/* Modal Actions */}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={tooEarly}
            onClick={() => onConfirm(chosenMinute)}
          >
            Confirm & Add Task
          </button>
        </div>
      </div>
    </div>
  );
}

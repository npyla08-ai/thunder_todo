import { useEffect, useRef, useState } from "react";

function formatRelativeTime(ts) {
  if (!ts) return "Just now";
  const diff = Math.max(0, Date.now() - Number(ts));
  if (diff < 60000) return "Just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
}

export function TeamActivityItem({ popup, onDismiss, onOpenTask }) {
  const [isHovered, setIsHovered] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (isHovered) {
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }
    timerRef.current = setTimeout(() => {
      onDismiss(popup.id);
    }, 12000);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isHovered, onDismiss, popup.id]);

  const typeIcon =
    popup.type === "progress"
      ? "📈"
      : popup.type === "note" || popup.type === "note_edit"
      ? "📝"
      : popup.type === "complete"
      ? "🎉"
      : popup.type === "revert"
      ? "🔄"
      : popup.type === "member_join"
      ? "👋"
      : popup.type === "edit"
      ? "✏️"
      : "👥";

  return (
    <div
      className="team-activity-popup"
      role="alert"
      aria-live="polite"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={e => {
        // If clicking dismiss button, don't trigger open
        if (e.target.closest(".team-popup-close")) return;
        onOpenTask(popup.taskId);
        onDismiss(popup.id);
      }}
    >
      <div className="team-popup-header">
        <div className="team-popup-badge-group">
          <span className="team-popup-icon" aria-hidden="true">
            {typeIcon}
          </span>
          <div className="team-popup-heading">
            <span className="team-popup-tag">Team Task Update</span>
            <strong className="team-popup-taskname" title={popup.taskText}>
              “{popup.taskText}”
            </strong>
          </div>
        </div>
        <button
          type="button"
          className="team-popup-close"
          onClick={e => {
            e.stopPropagation();
            onDismiss(popup.id);
          }}
          title="Dismiss notification"
          aria-label="Dismiss notification"
        >
          ✕
        </button>
      </div>

      <div className="team-popup-body">
        <p className="team-popup-message">{popup.message}</p>
      </div>

      <div className="team-popup-footer">
        <span className="team-popup-time">{formatRelativeTime(popup.createdAt || popup.timestamp)}</span>
        <button
          type="button"
          className="team-popup-btn"
          onClick={e => {
            e.stopPropagation();
            onOpenTask(popup.taskId);
            onDismiss(popup.id);
          }}
        >
          View Task ➔
        </button>
      </div>
      <div className="team-popup-progress-bar" />
    </div>
  );
}

export default function TeamActivityPopup({ popups = [], onDismiss, onOpenTask }) {
  if (!Array.isArray(popups) || popups.length === 0) return null;

  return (
    <aside
      className="team-activity-container"
      aria-label="Team task notifications"
    >
      {popups.map(item => (
        <TeamActivityItem
          key={item.id}
          popup={item}
          onDismiss={onDismiss}
          onOpenTask={onOpenTask}
        />
      ))}
    </aside>
  );
}

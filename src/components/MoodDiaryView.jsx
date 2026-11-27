import { useState } from "react";
import { formatDate } from "../format.js";
import EmptyState from "./EmptyState.jsx";
import { PencilIcon, TrashIcon, CheckIcon } from "./Icons.jsx";

const MOOD_META = {
  sad: { label: "Sad", emoji: "😔" },
  dull: { label: "Dull / Moody", emoji: "🥱" },
  stressed: { label: "Stressed", emoji: "😫" },
  happy: { label: "Happy / Joyful", emoji: "😄" },
  calm: { label: "Calm", emoji: "😌" },
  energetic: { label: "Energetic", emoji: "⚡" }
};

export default function MoodDiaryView({
  diaryEntries = [],
  moodLogs = [],
  onAddDiary,
  onEditDiary,
  onDeleteDiary,
  onOpenMoodModal,
  onOpenInterests
}) {
  const [activeSubTab, setActiveSubTab] = useState("diary"); // "diary" | "moods"
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [mood, setMood] = useState("happy");
  const [busy, setBusy] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editText, setEditText] = useState("");

  const latestMood = moodLogs[0] || null;
  const latestMoodMeta = latestMood ? MOOD_META[latestMood.mood] || { label: latestMood.mood, emoji: "💭" } : null;

  async function handleCreate(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await onAddDiary({
        title: title.trim() || "Diary Note",
        text: text.trim(),
        mood
      });
      setTitle("");
      setText("");
      setWriting(false);
    } finally {
      setBusy(false);
    }
  }

  function startEdit(entry) {
    setEditingId(entry.id);
    setEditTitle(entry.title || "");
    setEditText(entry.text || "");
  }

  async function saveEdit(e, id) {
    e.preventDefault();
    if (!editText.trim()) return;
    setBusy(true);
    try {
      await onEditDiary(id, {
        title: editTitle.trim(),
        text: editText.trim()
      });
      setEditingId(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mood-diary-page">
      {/* Top Banner Card */}
      <section className="diary-hero">
        <div className="hero-left">
          {latestMood ? (
            <div className="current-mood-banner">
              <span className="hero-emoji" aria-hidden="true">{latestMoodMeta.emoji}</span>
              <div>
                <span className="hero-sub">Latest Mood Check-in</span>
                <strong className="hero-title">{latestMoodMeta.label}</strong>
                {latestMood.note && <p className="hero-note">“{latestMood.note}”</p>}
                <span className="hero-time">{formatDate(latestMood.createdAt)}</span>
              </div>
            </div>
          ) : (
            <div className="current-mood-banner">
              <span className="hero-emoji" aria-hidden="true">💭</span>
              <div>
                <strong className="hero-title">How are you feeling today?</strong>
                <p className="hero-sub">Check in to get personalized comforts and suggestions.</p>
              </div>
            </div>
          )}
        </div>

        <div className="hero-actions">
          <button type="button" className="btn btn-primary" onClick={onOpenMoodModal}>
            😊 Check-in Mood
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setWriting(w => !w)}
          >
            {writing ? "✕ Close Form" : "✍️ Write Diary Note"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onOpenInterests} title="Edit food, rides & comfort preferences">
            ⚙️ Preferences
          </button>
        </div>
      </section>

      {/* New Diary Note Form */}
      {writing && (
        <section className="diary-write-panel">
          <h3>✍️ Write a Diary Entry</h3>
          <form onSubmit={handleCreate} className="diary-new-form">
            <div className="diary-form-top">
              <input
                type="text"
                className="diary-title-field"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Entry Title (optional)..."
                maxLength={100}
              />
              <select
                className="diary-mood-select"
                value={mood}
                onChange={e => setMood(e.target.value)}
                aria-label="Mood tag"
              >
                {Object.entries(MOOD_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.emoji} {meta.label}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              className="diary-textarea-field"
              rows={5}
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder="What happened today? How are you feeling? Capture your thoughts, wins, and memories..."
              maxLength={5000}
              required
            />

            <div className="diary-form-actions">
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => setWriting(false)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-small"
                disabled={busy || !text.trim()}
              >
                {busy ? "Saving..." : "💾 Save Diary Entry"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="diary-subtabs">
        <button
          type="button"
          className={`diary-tab-btn${activeSubTab === "diary" ? " active" : ""}`}
          onClick={() => setActiveSubTab("diary")}
        >
          📖 Diary Entries ({diaryEntries.length})
        </button>
        <button
          type="button"
          className={`diary-tab-btn${activeSubTab === "moods" ? " active" : ""}`}
          onClick={() => setActiveSubTab("moods")}
        >
          📊 Mood History ({moodLogs.length})
        </button>
      </div>

      {/* Tab 1: Diary Entries */}
      {activeSubTab === "diary" && (
        <section className="diary-entries-section">
          {diaryEntries.length > 0 ? (
            <div className="diary-card-grid">
              {diaryEntries.map(entry => {
                const meta = entry.mood ? MOOD_META[entry.mood] : null;
                const isEditing = editingId === entry.id;

                if (isEditing) {
                  return (
                    <article key={entry.id} className="diary-card editing">
                      <form onSubmit={e => saveEdit(e, entry.id)}>
                        <input
                          type="text"
                          className="diary-title-field"
                          value={editTitle}
                          onChange={e => setEditTitle(e.target.value)}
                          maxLength={100}
                          required
                        />
                        <textarea
                          className="diary-textarea-field"
                          rows={4}
                          value={editText}
                          onChange={e => setEditText(e.target.value)}
                          maxLength={5000}
                          required
                        />
                        <div className="diary-form-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-small"
                            onClick={() => setEditingId(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="btn btn-primary btn-small"
                            disabled={busy || !editText.trim()}
                          >
                            <CheckIcon /> Save Changes
                          </button>
                        </div>
                      </form>
                    </article>
                  );
                }

                return (
                  <article key={entry.id} className="diary-card">
                    <header className="diary-card-head">
                      <div className="diary-card-meta">
                        {meta && (
                          <span className="diary-mood-badge">
                            {meta.emoji} {meta.label}
                          </span>
                        )}
                        <time className="diary-date">{formatDate(entry.createdAt)}</time>
                      </div>
                      <div className="diary-card-actions">
                        <button
                          type="button"
                          className="btn-icon"
                          title="Edit entry"
                          onClick={() => startEdit(entry)}
                        >
                          <PencilIcon />
                        </button>
                        <button
                          type="button"
                          className="btn-icon btn-del"
                          title="Delete entry"
                          onClick={() => onDeleteDiary(entry.id)}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </header>
                    <h4 className="diary-card-title">{entry.title}</h4>
                    <p className="diary-card-body">{entry.text}</p>
                    {entry.updatedAt && (
                      <span className="diary-edited-tag">Edited {formatDate(entry.updatedAt)}</span>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState icon="📖" title="No diary notes yet">
              Capture your happy moments, reflections, or comfort thoughts. Click <strong>“✍️ Write Diary Note”</strong> above to create your first entry!
            </EmptyState>
          )}
        </section>
      )}

      {/* Tab 2: Mood Timeline */}
      {activeSubTab === "moods" && (
        <section className="mood-timeline-section">
          {moodLogs.length > 0 ? (
            <ul className="mood-timeline-list">
              {moodLogs.map(log => {
                const meta = MOOD_META[log.mood] || { label: log.mood, emoji: "💭" };
                return (
                  <li key={log.id} className="mood-timeline-item">
                    <span className="timeline-emoji" aria-hidden="true">{meta.emoji}</span>
                    <div className="timeline-info">
                      <div className="timeline-top">
                        <strong className="timeline-label">{meta.label}</strong>
                        <time className="timeline-time">{formatDate(log.createdAt)}</time>
                      </div>
                      {log.note && <p className="timeline-note">“{log.note}”</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState icon="📊" title="No mood check-ins recorded yet">
              Check in with your mood using the <strong>“😊 Check-in Mood”</strong> button above to start your mood timeline!
            </EmptyState>
          )}
        </section>
      )}
    </div>
  );
}

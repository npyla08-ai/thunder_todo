import { useState } from "react";

const MOODS = [
  { key: "sad", label: "Sad", emoji: "😔", color: "var(--amber)" },
  { key: "dull", label: "Dull / Moody", emoji: "🥱", color: "var(--muted)" },
  { key: "stressed", label: "Stressed", emoji: "😫", color: "var(--red)" },
  { key: "happy", label: "Happy / Joyful", emoji: "😄", color: "var(--green)" },
  { key: "calm", label: "Calm", emoji: "😌", color: "var(--accent)" },
  { key: "energetic", label: "Energetic", emoji: "⚡", color: "#f59e0b" }
];

export default function MoodModal({
  user,
  onSaveMood,
  onSaveDiary,
  onAddTask,
  onClose,
  onOpenInterests
}) {
  const [selectedMood, setSelectedMood] = useState("happy");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [step, setStep] = useState("select"); // "select" | "result"
  const [resultData, setResultData] = useState(null);

  // Diary form states for happy/calm/venting moods
  const [diaryTitle, setDiaryTitle] = useState("");
  const [diaryText, setDiaryText] = useState("");
  const [diarySaved, setDiarySaved] = useState(false);
  const [diaryBusy, setDiaryBusy] = useState(false);
  const [showDiaryWriter, setShowDiaryWriter] = useState(false);
  const [addedTasks, setAddedTasks] = useState(new Set());

  async function handleMoodSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg("");
    try {
      const res = await onSaveMood(selectedMood, note);
      if (res) {
        setResultData(res);
        setStep("result");
        if (res.promptDiary) {
          setShowDiaryWriter(true);
          setDiaryTitle(`Joyful reflections · ${new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}`);
        }
      }
    } catch (err) {
      setErrorMsg(err.message || "Failed to record mood. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDiarySubmit(e) {
    e.preventDefault();
    if (!diaryText.trim()) return;
    setDiaryBusy(true);
    try {
      await onSaveDiary({
        title: diaryTitle.trim() || "Diary Note",
        text: diaryText.trim(),
        mood: selectedMood
      });
      setDiarySaved(true);
    } finally {
      setDiaryBusy(false);
    }
  }

  async function handleAddSelfCareTask(taskText, suggestionId) {
    if (!taskText || addedTasks.has(suggestionId)) return;
    try {
      await onAddTask(taskText);
      setAddedTasks(prev => new Set([...prev, suggestionId]));
    } catch {
      /* handled in parent */
    }
  }

  const currentMoodObj = MOODS.find(m => m.key === selectedMood) || MOODS[0];

  return (
    <div
      className="modal-backdrop"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal mood-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Daily Mood Check-in"
      >
        {step === "select" ? (
          <>
            <div className="mood-modal-head">
              <span className="mood-modal-icon" aria-hidden="true">💭</span>
              <div>
                <h3>How are you feeling right now?</h3>
                <p className="mood-modal-sub">
                  Check in with your mood so we can offer tailored suggestions &amp; reflections.
                </p>
              </div>
            </div>

            <form onSubmit={handleMoodSubmit} className="mood-form">
              {errorMsg && (
                <div className="deadline-alert-banner" style={{ background: "rgba(239, 68, 68, 0.15)", borderColor: "var(--red)", marginBottom: "1rem" }}>
                  <span className="deadline-alert-icon" aria-hidden="true">⚠️</span>
                  <p className="deadline-alert-text"><strong>{errorMsg}</strong></p>
                </div>
              )}

              <div className="mood-grid" role="radiogroup" aria-label="Select your current mood">
                {MOODS.map(m => {
                  const active = selectedMood === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`mood-card${active ? " active" : ""}`}
                      onClick={() => setSelectedMood(m.key)}
                    >
                      <span className="mood-emoji" aria-hidden="true">{m.emoji}</span>
                      <span className="mood-title">{m.label}</span>
                    </button>
                  );
                })}
              </div>

              <label className="field mood-note-field">
                <span>Want to add a brief note? (optional)</span>
                <input
                  type="text"
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="e.g. Tough morning at work, great workout, feeling relaxed..."
                  maxLength={300}
                />
              </label>

              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
                  Skip for now
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "Checking in..." : "Continue →"}
                </button>
              </div>
            </form>
          </>
        ) : (
          <>
            {/* Step 2: Personalized outcome */}
            <div className="mood-result-head">
              <span className="mood-big-emoji" aria-hidden="true">{currentMoodObj.emoji}</span>
              <div>
                <h3>You're feeling {currentMoodObj.label}</h3>
                <p className="mood-result-message">{resultData?.message}</p>
              </div>
            </div>

            {/* Personalized Suggestions for Sad / Dull / Stressed */}
            {["sad", "dull", "stressed"].includes(selectedMood) && (
              <div className="mood-suggestions-section">
                <h4>Suggested comforting things you can do:</h4>
                <div className="mood-suggestion-cards">
                  {resultData?.suggestions?.map(sug => {
                    const isAdded = addedTasks.has(sug.id);
                    return (
                      <div key={sug.id} className="mood-suggestion-item">
                        <span className="sug-icon" aria-hidden="true">{sug.icon}</span>
                        <div className="sug-content">
                          <strong className="sug-title">{sug.title}</strong>
                          <p className="sug-desc">{sug.description}</p>
                        </div>
                        {sug.actionableTask && (
                          <button
                            type="button"
                            className={`btn btn-small ${isAdded ? "btn-ghost" : "btn-primary"}`}
                            disabled={isAdded}
                            onClick={() => handleAddSelfCareTask(sug.actionableTask, sug.id)}
                            title="Add to your tasks"
                          >
                            {isAdded ? "✓ Added" : "＋ Add as task"}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {!showDiaryWriter && (
                  <div className="mood-vent-option">
                    <p>Writing down what’s bothering you can help ease your mind.</p>
                    <button
                      type="button"
                      className="btn btn-secondary btn-small"
                      onClick={() => {
                        setShowDiaryWriter(true);
                        setDiaryTitle(`Thoughts & reflections · ${new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}`);
                      }}
                    >
                      ✍️ Write out your thoughts in your Diary
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Joyful / Happy / Energetic / Calm Suggestions */}
            {["happy", "energetic", "calm"].includes(selectedMood) && resultData?.suggestions?.length > 0 && (
              <div className="mood-suggestions-section">
                <h4>Ideas for your positive energy:</h4>
                <div className="mood-suggestion-cards">
                  {resultData.suggestions.filter(s => !s.isDiaryAction).map(sug => {
                    const isAdded = addedTasks.has(sug.id);
                    return (
                      <div key={sug.id} className="mood-suggestion-item">
                        <span className="sug-icon" aria-hidden="true">{sug.icon}</span>
                        <div className="sug-content">
                          <strong className="sug-title">{sug.title}</strong>
                          <p className="sug-desc">{sug.description}</p>
                        </div>
                        {sug.actionableTask && (
                          <button
                            type="button"
                            className={`btn btn-small ${isAdded ? "btn-ghost" : "btn-primary"}`}
                            disabled={isAdded}
                            onClick={() => handleAddSelfCareTask(sug.actionableTask, sug.id)}
                          >
                            {isAdded ? "✓ Added" : "＋ Add as task"}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Diary Writer Form */}
            {showDiaryWriter && (
              <div className="mood-diary-writer">
                <h4>
                  📖 {["happy", "energetic"].includes(selectedMood) ? "Capture your joy in a Diary note" : "Reflective Diary Note"}
                </h4>
                {diarySaved ? (
                  <div className="diary-saved-alert">
                    <span>✅ Saved to your Diary &amp; Mood log! You can view it anytime in the “📖 Mood &amp; Diary” tab.</span>
                  </div>
                ) : (
                  <form onSubmit={handleDiarySubmit} className="inline-diary-form">
                    <input
                      type="text"
                      className="diary-title-input"
                      value={diaryTitle}
                      onChange={e => setDiaryTitle(e.target.value)}
                      placeholder="Title of this entry..."
                      maxLength={100}
                    />
                    <textarea
                      className="diary-textarea"
                      rows={4}
                      value={diaryText}
                      onChange={e => setDiaryText(e.target.value)}
                      placeholder={
                        ["happy", "energetic"].includes(selectedMood)
                          ? "What made you so happy today? What are you grateful for?"
                          : "Write down whatever is on your heart right now..."
                      }
                      maxLength={5000}
                      required
                    />
                    <div className="diary-form-actions">
                      <button
                        type="submit"
                        className="btn btn-primary btn-small"
                        disabled={diaryBusy || !diaryText.trim()}
                      >
                        {diaryBusy ? "Saving..." : "💾 Save to Diary"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            <div className="modal-actions mood-actions-end">
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => {
                  onClose();
                  onOpenInterests();
                }}
              >
                ⚙️ Update Interests
              </button>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

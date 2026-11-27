import { useState } from "react";

export default function InterestsModal({ initialPreferences, onSave, onCancel, isFirstTime = false }) {
  const [likesBikeRides, setLikesBikeRides] = useState(() => initialPreferences?.likesBikeRides ?? true);
  const [favoriteFoods, setFavoriteFoods] = useState(() => initialPreferences?.favoriteFoods ?? "");
  const [likesOutdoorEating, setLikesOutdoorEating] = useState(() => initialPreferences?.likesOutdoorEating ?? true);
  const [sadActivities, setSadActivities] = useState(() => initialPreferences?.sadActivities ?? "");
  const [happyActivities, setHappyActivities] = useState(() => initialPreferences?.happyActivities ?? "");
  const [specialInterests, setSpecialInterests] = useState(() => initialPreferences?.specialInterests ?? "");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg("");
    try {
      await onSave({
        likesBikeRides,
        favoriteFoods: favoriteFoods.trim(),
        likesOutdoorEating,
        sadActivities: sadActivities.trim(),
        happyActivities: happyActivities.trim(),
        specialInterests: specialInterests.trim()
      });
    } catch (err) {
      setErrorMsg(err.message || "Failed to save preferences. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={e => {
        if (e.target === e.currentTarget && !isFirstTime) onCancel();
      }}
    >
      <div
        className="modal interests-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Your Interests and Preferences"
      >
        <div className="interests-modal-head">
          <span className="interests-icon" aria-hidden="true">✨</span>
          <div>
            <h3>{isFirstTime ? "Welcome! Tell us what you like" : "My Interests & Comforts"}</h3>
            <p className="interests-sub">
              We personalize your mood suggestions and self-care recommendations based on what you love.
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="interests-form">
          {errorMsg && (
            <div className="deadline-alert-banner" style={{ background: "rgba(239, 68, 68, 0.15)", borderColor: "var(--red)", marginBottom: "1rem" }}>
              <span className="deadline-alert-icon" aria-hidden="true">⚠️</span>
              <p className="deadline-alert-text"><strong>{errorMsg}</strong></p>
            </div>
          )}

          {/* Bike rides question */}
          <div className="preference-group">
            <label className="pref-label">
              <span>🏍️ Do you enjoy bike rides or drives?</span>
            </label>
            <div className="pref-toggle-buttons">
              <button
                type="button"
                className={`btn btn-toggle${likesBikeRides ? " active" : ""}`}
                onClick={() => setLikesBikeRides(true)}
              >
                Yes, love rides &amp; drives
              </button>
              <button
                type="button"
                className={`btn btn-toggle${!likesBikeRides ? " active" : ""}`}
                onClick={() => setLikesBikeRides(false)}
              >
                Not really
              </button>
            </div>
          </div>

          {/* Outdoor eating question */}
          <div className="preference-group">
            <label className="pref-label">
              <span>🍽️ Do you enjoy dining out or having food outside?</span>
            </label>
            <div className="pref-toggle-buttons">
              <button
                type="button"
                className={`btn btn-toggle${likesOutdoorEating ? " active" : ""}`}
                onClick={() => setLikesOutdoorEating(true)}
              >
                Yes, love eating out
              </button>
              <button
                type="button"
                className={`btn btn-toggle${!likesOutdoorEating ? " active" : ""}`}
                onClick={() => setLikesOutdoorEating(false)}
              >
                Prefer home food
              </button>
            </div>
          </div>

          {/* Favorite foods */}
          <label className="field">
            <span>🍕 Favorite foods / dishes you love</span>
            <input
              type="text"
              value={favoriteFoods}
              onChange={e => setFavoriteFoods(e.target.value)}
              placeholder="e.g. Biryani, Pizza, Burgers, Ice cream, Coffee..."
              maxLength={200}
            />
          </label>

          {/* What to do when sad / dull */}
          <label className="field">
            <span>🌧️ What comforts you when you feel sad, dull, or stressed?</span>
            <input
              type="text"
              value={sadActivities}
              onChange={e => setSadActivities(e.target.value)}
              placeholder="e.g. Night bike ride, favorite playlist, walk in park, nap, talk to a friend..."
              maxLength={300}
            />
          </label>

          {/* What to do when happy / joyful */}
          <label className="field">
            <span>☀️ What do you like to do when you're happy and full of joy?</span>
            <input
              type="text"
              value={happyActivities}
              onChange={e => setHappyActivities(e.target.value)}
              placeholder="e.g. Write diary, treat myself, celebrate with friends, dance..."
              maxLength={300}
            />
          </label>

          {/* Special interests & hobbies */}
          <label className="field">
            <span>🎨 Special interests, hobbies &amp; passions</span>
            <input
              type="text"
              value={specialInterests}
              onChange={e => setSpecialInterests(e.target.value)}
              placeholder="e.g. Gaming, photography, gym, movies, coding, reading..."
              maxLength={300}
            />
          </label>

          <div className="modal-actions">
            {!isFirstTime && (
              <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
                Cancel
              </button>
            )}
            {isFirstTime && (
              <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
                Skip for now
              </button>
            )}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Saving..." : "Save Preferences"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

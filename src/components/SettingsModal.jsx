import { useState, useEffect } from "react";

export default function SettingsModal({
  user,
  onClose,
  onUpdateProfile,
  onUpdatePassword,
  pushToast
}) {
  const [activeTab, setActiveTab] = useState("profile"); // "profile" | "password"

  // Profile fields
  const [name, setName] = useState(user?.name || "");
  const [identifier, setIdentifier] = useState(user?.identifier || "");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");

  // Password fields
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape" && !profileBusy && !passwordBusy) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, profileBusy, passwordBusy]);

  const rawId = identifier.trim();
  const isEmail = rawId.includes("@");
  const isPhone = !isEmail && rawId.replace(/[^\d]/g, "").length >= 7;

  const profileHasChanges =
    name.trim() !== (user?.name || "").trim() ||
    identifier.trim().toLowerCase() !== (user?.identifier || "").trim().toLowerCase();

  async function handleProfileSubmit(e) {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanId = identifier.trim();

    if (!cleanName) {
      setProfileError("User name cannot be empty.");
      return;
    }
    if (!cleanId) {
      setProfileError("Email or mobile phone number is required.");
      return;
    }

    setProfileBusy(true);
    setProfileError("");
    try {
      const updated = await onUpdateProfile(cleanName, cleanId);
      if (updated) {
        pushToast("✨ Account profile updated successfully!");
        onClose();
      }
    } catch (err) {
      setProfileError(err.message || "Failed to update profile. Please try again.");
    } finally {
      setProfileBusy(false);
    }
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault();

    if (!currentPassword) {
      setPasswordError("Please enter your current password.");
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirm password do not match.");
      return;
    }

    setPasswordBusy(true);
    setPasswordError("");
    try {
      const ok = await onUpdatePassword(currentPassword, newPassword);
      if (ok) {
        pushToast("🔒 Password changed successfully!");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        onClose();
      }
    } catch (err) {
      setPasswordError(err.message || "Failed to update password. Please check your current password.");
    } finally {
      setPasswordBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={e => {
        if (e.target === e.currentTarget && !profileBusy && !passwordBusy) {
          onClose();
        }
      }}
    >
      <div
        className="modal settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Account Settings"
      >
        <div className="settings-modal-header">
          <div className="settings-header-title">
            <span className="settings-header-icon" aria-hidden="true">⚙️</span>
            <div>
              <h3>Account Settings</h3>
              <p className="settings-header-sub">Manage your profile information and login password</p>
            </div>
          </div>
          <button
            type="button"
            className="btn-icon settings-close-btn"
            onClick={onClose}
            aria-label="Close settings"
            title="Close"
          >
            ✕
          </button>
        </div>

        {/* Navigation tabs */}
        <div className="settings-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "profile"}
            className={`settings-tab-btn${activeTab === "profile" ? " active" : ""}`}
            onClick={() => setActiveTab("profile")}
          >
            👤 Profile & Contact
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "password"}
            className={`settings-tab-btn${activeTab === "password" ? " active" : ""}`}
            onClick={() => setActiveTab("password")}
          >
            🔒 Security & Password
          </button>
        </div>

        {/* Tab 1: Profile & Contact */}
        {activeTab === "profile" && (
          <form onSubmit={handleProfileSubmit} className="settings-form">
            {profileError && (
              <div className="settings-alert-banner error" role="alert">
                <span aria-hidden="true">⚠️</span>
                <span>{profileError}</span>
              </div>
            )}

            <div className="settings-field-group">
              <label htmlFor="settings-name" className="settings-label">
                User Name
              </label>
              <input
                id="settings-name"
                type="text"
                className="input settings-input"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Enter your name..."
                maxLength={60}
                required
              />
              <span className="settings-help-text">
                Appears on your <strong>{name.trim() || "User"} Control Room!</strong> banner, task milestones, and notes.
              </span>
            </div>

            <div className="settings-field-group">
              <label htmlFor="settings-identifier" className="settings-label">
                Email or Mobile Number
                {isEmail && <span className="settings-type-badge email">📧 Email format</span>}
                {isPhone && <span className="settings-type-badge phone">📱 Mobile number</span>}
              </label>
              <input
                id="settings-identifier"
                type="text"
                className="input settings-input"
                value={identifier}
                onChange={e => setIdentifier(e.target.value)}
                placeholder="name@example.com or 10-digit mobile"
                maxLength={100}
                required
              />
              <span className="settings-help-text">
                Used to log in to your account and to receive team task invites from collaborators.
              </span>
            </div>

            <div className="settings-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onClose}
                disabled={profileBusy}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={profileBusy || !profileHasChanges}
              >
                {profileBusy ? "Saving Changes…" : "Save Profile"}
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: Security & Password */}
        {activeTab === "password" && (
          <form onSubmit={handlePasswordSubmit} className="settings-form">
            {passwordError && (
              <div className="settings-alert-banner error" role="alert">
                <span aria-hidden="true">⚠️</span>
                <span>{passwordError}</span>
              </div>
            )}

            <div className="settings-field-group">
              <label htmlFor="settings-curr-pass" className="settings-label">
                Current Password
              </label>
              <div className="settings-password-wrap">
                <input
                  id="settings-curr-pass"
                  type={showCurrent ? "text" : "password"}
                  className="input settings-input"
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password..."
                  required
                />
                <button
                  type="button"
                  className="settings-toggle-pass"
                  onClick={() => setShowCurrent(prev => !prev)}
                  title={showCurrent ? "Hide password" : "Show password"}
                  aria-label={showCurrent ? "Hide current password" : "Show current password"}
                >
                  {showCurrent ? "🙈" : "👁️"}
                </button>
              </div>
              <span className="settings-help-text">Required to verify your identity.</span>
            </div>

            <div className="settings-field-group">
              <label htmlFor="settings-new-pass" className="settings-label">
                New Password
              </label>
              <div className="settings-password-wrap">
                <input
                  id="settings-new-pass"
                  type={showNew ? "text" : "password"}
                  className="input settings-input"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Enter new password (min. 6 chars)..."
                  minLength={6}
                  required
                />
                <button
                  type="button"
                  className="settings-toggle-pass"
                  onClick={() => setShowNew(prev => !prev)}
                  title={showNew ? "Hide password" : "Show password"}
                  aria-label={showNew ? "Hide new password" : "Show new password"}
                >
                  {showNew ? "🙈" : "👁️"}
                </button>
              </div>
              <span className="settings-help-text">Must be at least 6 characters.</span>
            </div>

            <div className="settings-field-group">
              <label htmlFor="settings-confirm-pass" className="settings-label">
                Confirm New Password
                {confirmPassword && newPassword === confirmPassword && (
                  <span className="settings-type-badge match">✓ Passwords match</span>
                )}
                {confirmPassword && newPassword !== confirmPassword && (
                  <span className="settings-type-badge mismatch">✕ Do not match</span>
                )}
              </label>
              <input
                id="settings-confirm-pass"
                type="password"
                className="input settings-input"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password..."
                minLength={6}
                required
              />
            </div>

            <div className="settings-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onClose}
                disabled={passwordBusy}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={
                  passwordBusy ||
                  !currentPassword ||
                  !newPassword ||
                  newPassword.length < 6 ||
                  newPassword !== confirmPassword
                }
              >
                {passwordBusy ? "Updating Password…" : "Update Password"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

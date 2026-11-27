import { useState } from "react";
import { useAuth } from "../AuthContext.jsx";
import Logo from "../components/Logo.jsx";
import ThorLogin from "../components/ThorLogin.jsx";
import { armThunderAudio, playThunder } from "../components/thorStorm.js";

export default function AuthPage({ thor, leaving, onThrow, onFinish }) {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState("login"); // "login" | "signup"
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const [sound, setSound] = useState(() => {
    try {
      return localStorage.getItem("todoapp.thunder") !== "off";
    } catch {
      return true;
    }
  });

  function toggleSound() {
    setSound(prev => {
      const next = !prev;
      try {
        localStorage.setItem("todoapp.thunder", next ? "on" : "off");
      } catch {}
      if (next) armThunderAudio();
      return next;
    });
  }

  function switchMode(next) {
    if (busy) return;
    setMode(next);
    setError("");
  }

  async function onSubmit(e) {
    e.preventDefault();
    if (busy) return;
    setError("");

    if (mode === "signup" && !name.trim()) {
      setError("Please enter your name/username.");
      return;
    }

    if (mode === "signup" && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setBusy(true);
    if (sound) armThunderAudio();

    try {
      const showSuccess = () => new Promise(resolve => {
        setSuccess(true);
        setError("");
        window.setTimeout(resolve, 2700);
      });
      const onSuccess = thor ? onThrow : showSuccess;
      if (!thor && sound) playThunder();
      if (mode === "signup") await signup(name, identifier, password, onSuccess);
      else await login(identifier, password, onSuccess);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const form = (
    <form key={mode} className={`auth-form auth-form-${mode}`} onSubmit={onSubmit}>
      {mode === "signup" && (
        <label className="field">
          <span>Your name / username</span>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="e.g. Nikhil"
            maxLength={60}
            autoComplete="name"
            required
          />
        </label>
      )}

      <label className="field">
        <span>Email or mobile number</span>
        <input
          value={identifier}
          onChange={e => setIdentifier(e.target.value)}
          placeholder="you@example.com or 98765 43210"
          autoComplete="username"
          required
        />
      </label>

      <label className="field">
        <span>Password</span>
        <input
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder={mode === "signup" ? "Create a password (min. 6 characters)" : "Your password"}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          required
        />
      </label>

      {mode === "signup" && (
        <label className="field">
          <span>Confirm password</span>
          <input
            type="password"
            value={confirm}
            onChange={e => setConfirm(e.target.value)}
            placeholder="Repeat your password"
            autoComplete="new-password"
            required
          />
        </label>
      )}

      {error && (
        <div className="auth-error" role="alert">
          ⚠️ {error}
        </div>
      )}

      <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
        {busy ? "Please wait…" : mode === "login" ? (thor ? "Log in" : "Login") : "Create account"}
        {thor && <span aria-hidden="true">→</span>}
      </button>
    </form>
  );

  if (thor) {
    return (
      <ThorLogin
        mode={mode}
        switchMode={switchMode}
        busy={busy}
        leaving={leaving}
        onFinish={onFinish}
        sound={sound}
        toggleSound={toggleSound}
      >
        {form}
      </ThorLogin>
    );
  }

  return (
    <div className="auth-wrap">
      <div className={`auth-card auth-card-${mode}${success ? " auth-card-dusting" : ""}`}>
        <div className="auth-brand">
          <div className="auth-logo" aria-hidden="true">
            <Logo size={48} />
          </div>
          <h1>Todo</h1>
          <p>Deadlines, live timers &amp; an archive</p>
        </div>

        <div className={`auth-toggle auth-toggle-${mode}`} role="tablist" aria-label="Login or sign up">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={mode === "login" ? "active" : ""}
            onClick={() => switchMode("login")}
          >
            Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signup"}
            className={mode === "signup" ? "active" : ""}
            onClick={() => switchMode("signup")}
          >
            Sign Up
          </button>
        </div>

        {form}

        <p className="auth-switch">
          {mode === "login" ? (
            <>
              New here?{" "}
              <button type="button" onClick={() => switchMode("signup")}>
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button type="button" onClick={() => switchMode("login")}>
                Login
              </button>
            </>
          )}
        </p>

        <p className="auth-note">Your account and tasks are stored on this computer.</p>
      </div>
      {success && <div className="snap-scene">
        <div className="titan-figure">
          <svg viewBox="0 0 240 330" role="presentation">
            <defs><linearGradient id="purple-skin" x2="0" y2="1"><stop stopColor="#bd82b0"/><stop offset="1" stopColor="#69417e"/></linearGradient><linearGradient id="gold-armor" x2="0" y2="1"><stop stopColor="#ffe083"/><stop offset="1" stopColor="#a96d24"/></linearGradient></defs>
            <ellipse cx="112" cy="313" rx="77" ry="11" fill="rgba(0,0,0,.28)" />
            <path d="M49 308 54 192Q57 143 85 126L145 126Q179 145 181 199L190 308 148 308 139 219 121 308 82 308 88 216 78 308Z" fill="#46304f" stroke="#211a2d" strokeWidth="7" />
            <path d="m58 166 41-41 19 19 23-19 39 42-14 55-36-22-27 30-37-24Z" fill="url(#gold-armor)" stroke="#704b20" strokeWidth="6" />
            <path d="m101 134 18 26 21-27 11 43-30 22-28-21Z" fill="#6b3c59" stroke="#38233b" strokeWidth="4" />
            <path d="M76 57Q72 28 97 15L130 17Q160 29 154 65L143 99Q132 119 103 112L82 91Z" fill="url(#purple-skin)" stroke="#42264c" strokeWidth="6" />
            <path d="M79 65 97 52 112 61 126 51 151 64 147 74 126 69 112 78 88 74Z" fill="url(#gold-armor)" stroke="#704b20" strokeWidth="3" />
            <path d="m101 86 11 4 11-5-4 13-9 5-8-6Z" fill="#49314b" />
            <path d="m108 102 6 2m-17 8 4 10m11-9-1 11m8-14-4 11" stroke="#e3b0c8" strokeWidth="4" strokeLinecap="round" />
            <g className="snap-arm"><path d="M156 157q30-9 39-39l11-39q3-13 12-10 9 3 5 15l-6 20q13-23 22-15 8 7-3 21l-13 20q-3 26-37 48Z" fill="url(#purple-skin)" stroke="#42264c" strokeWidth="7" />
              <path d="m183 169 34 17-15 28-36-16Z" fill="url(#gold-armor)" stroke="#704b20" strokeWidth="6" />
              <path d="m203 82 3-23q2-11 10-9 8 2 5 13l-3 22m-12 2 11-23q6-10 13-5 7 5 0 15l-11 21m-11 0 20-17q9-7 14 0 4 7-5 15l-18 17" fill="none" stroke="#d3a6cc" strokeWidth="10" strokeLinecap="round" />
              <path d="m217 184 10-17m-18 11 9-18m-2 31 12-15" stroke="#8be0d0" strokeWidth="5" strokeLinecap="round" />
              <circle className="gauntlet-stone" cx="199" cy="190" r="9" fill="#69e3cf" stroke="#fff0a0" strokeWidth="3" />
            </g>
            <path d="m49 170-23 33 20 17 26-28Z" fill="url(#gold-armor)" stroke="#704b20" strokeWidth="6" />
          </svg>
          <span className="snap-flash">✦</span>
          <span className="snap-caption">SNAP!</span>
        </div>
        <div className="dust-burst">{Array.from({ length: 56 }, (_, i) => <i key={i} style={{ "--i": i, "--dx": `${((i * 37) % 240) - 120}px`, "--dy": `${((i * 61) % 240) - 120}px`, "--size": `${3 + (i % 5)}px` }} />)}</div>
        <div className="snap-success" role="status">{mode === "login" ? "Welcome back!" : "Your account is ready!"}<span>Taking you to your tasks…</span></div>
      </div>}
    </div>
  );
}

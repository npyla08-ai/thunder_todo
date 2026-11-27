import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CheckIcon } from "./Icons.jsx";
import { drawLightning, playThunder, armThunderAudio } from "./thorStorm.js";
import StormThor from "./StormThor.jsx";
import hammer from "../assets/thor/storm-hammer.webp";
import "./thorLogin.css";

export default function ThorLogin({
  mode,
  switchMode,
  busy,
  leaving,
  onFinish,
  sound: soundProp,
  toggleSound: toggleSoundProp,
  children
}) {
  const viewport = useRef(null);
  const launchPoint = useRef(null);
  const panel = useRef(null);
  const effects = useRef(null);
  const [internalSound, setInternalSound] = useState(() => {
    try {
      return localStorage.getItem("todoapp.thunder") !== "off";
    } catch {
      return true;
    }
  });

  const sound = soundProp !== undefined ? soundProp : internalSound;

  function handleToggleSound() {
    if (toggleSoundProp) {
      toggleSoundProp();
    } else {
      setInternalSound(prev => {
        const next = !prev;
        try {
          localStorage.setItem("todoapp.thunder", next ? "on" : "off");
        } catch {}
        if (next) armThunderAudio();
        return next;
      });
    }
  }

  const login = mode === "login";

  function armAudio() {
    if (!sound || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    armThunderAudio();
  }

  useLayoutEffect(() => {
    if (!leaving) return;
    const scene = viewport.current;
    if (sound) playThunder();
    let stopLightning;
    const releaseTimer = window.setTimeout(() => {
      // Measure the animated joint at release, including its current hover height.
      const point = launchPoint.current.getBoundingClientRect();
      const target = panel.current.getBoundingClientRect();
      const hand = { x: point.left + point.width / 2, y: point.top + point.height / 2 };
      const impact = {
        x: target.left + target.width * .73,
        y: Math.min(innerHeight * .8, Math.max(innerHeight * .3, target.top + target.height * .53))
      };
      for (const [name, position] of [["hand", hand], ["impact", impact]]) {
        scene.style.setProperty(`--${name}-x`, `${position.x}px`);
        scene.style.setProperty(`--${name}-y`, `${position.y}px`);
      }
      // The circle has a two-unit diameter in the same coordinate system as the prop.
      scene.style.setProperty("--release-width", `${point.width * 174}px`);
      scene.classList.add("thor-released");
      stopLightning = drawLightning(effects.current, hand, impact);
    }, 355);
    const timeout = window.setTimeout(onFinish, 1750);
    return () => {
      clearTimeout(releaseTimer);
      clearTimeout(timeout);
      stopLightning?.();
      scene.classList.remove("thor-released");
    };
  }, [leaving, sound, onFinish]);

  return (
    <div className={`thor-viewport${leaving ? " thor-throw" : ""}`} ref={viewport}>
      <div className="thor-curtain" onAnimationEnd={e => {
        if (e.target === e.currentTarget && e.animationName === "thor-pull") onFinish();
      }}>
        <div className="thor-sky" aria-hidden="true" />
        <div className="thor-sheet-lightning" aria-hidden="true" />
        <div className="thor-scroll">
          <div className="thor-layout">
            <aside className="thor-landscape" aria-label="Thor hovers above the rocks with Mjolnir in hand.">
              <div className="thor-camera">
                <StormThor launchPoint={launchPoint} />
              </div>
              <div className="thor-wordmark"><CheckIcon /> Todo</div>
            </aside>
            <main className="thor-main" inert={leaving || undefined}>
              <button
                className={`thor-sound ${sound ? "sound-on" : "sound-off"}`}
                type="button"
                aria-label={sound ? "Thunder sound enabled (click to mute)" : "Thunder sound disabled (click to enable)"}
                aria-pressed={sound}
                disabled={busy}
                onClick={handleToggleSound}
              >
                <span aria-hidden="true" className="thor-meter"><i /><i /><i /><i /></span>
                <span>{sound ? "⚡ Sound: ON" : "🔇 Sound: OFF"}</span>
              </button>
              <section className="thor-panel" ref={panel} onSubmitCapture={armAudio}>
                <h1>{login ? "Welcome back." : "Create an account."}</h1>
                <p className="thor-intro">{login ? "Log in to your tasks and deadlines." : "Keep your tasks and deadlines in one place."}</p>
                {children}
                <p className="thor-switch">{login ? "New here?" : "Already have an account?"}{" "}
                  <button type="button" disabled={busy} onClick={() => switchMode(login ? "signup" : "login")}>
                    {login ? "Create an account" : "Log in"}
                  </button>
                </p>
                <p className="thor-note">Your account and tasks are stored on this computer.</p>
              </section>
            </main>
          </div>
        </div>
        <canvas className="thor-arcs" ref={effects} aria-hidden="true" />
        <div className="thor-flight" aria-hidden="true"><img src={hammer} alt="" /></div>
      </div>
      {leaving && <span className="thor-status" role="status">Opening your tasks…</span>}
    </div>
  );
}

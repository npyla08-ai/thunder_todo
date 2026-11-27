// Start at release so the lightning and the detached prop share a trajectory.
export function drawLightning(canvas, hand, impact) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const { width, height } = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);

  function bolt(from, to, count, spread, lineWidth) {
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      const jitter = Math.sin(t * Math.PI) * spread;
      ctx.lineTo(from.x + (to.x - from.x) * t + (Math.random() - .5) * jitter,
        from.y + (to.y - from.y) * t + (Math.random() - .5) * jitter);
    }
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  let frame;
  const start = performance.now();
  function draw(now) {
    const elapsed = now - start;
    ctx.clearRect(0, 0, width, height);
    if (elapsed > 685) return;
    const progress = Math.min(elapsed / 385, 1);
    const head = { x: hand.x + (impact.x - hand.x) * progress, y: hand.y + (impact.y - hand.y) * progress };
    ctx.globalAlpha = Math.min(progress * 8, 1) * Math.min((685 - elapsed) / 300, 1);
    ctx.strokeStyle = "#e4f8ff";
    ctx.shadowColor = "#78bcff";
    ctx.shadowBlur = 13;
    bolt(hand, head, 32, 24, 2.2);
    bolt({ x: head.x - width * .18, y: -12 }, head, 31, 55, 1.6);
    bolt({ x: head.x - width * .25, y: head.y * .18 }, { x: head.x - width * .09, y: head.y * .5 }, 14, 24, .9);
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

import thunderAudioUrl from "../assets/thunder-clap.mp3";

let thunderAudioInstance = null;

export function getThunderAudio() {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!thunderAudioInstance) {
    try {
      thunderAudioInstance = new Audio(thunderAudioUrl);
      thunderAudioInstance.preload = "auto";
    } catch (e) {
      console.warn("Could not create thunder audio element:", e);
    }
  }
  return thunderAudioInstance;
}

export function armThunderAudio() {
  try {
    const audio = getThunderAudio();
    if (audio) {
      audio.load();
    }
  } catch {}
}

export function playThunder() {
  try {
    const audio = getThunderAudio();
    if (audio) {
      audio.currentTime = 0;
      audio.volume = 0.9;
      const promise = audio.play();
      if (promise && typeof promise.catch === "function") {
        promise.catch(err => {
          console.warn("Thunder sound playback interrupted:", err);
        });
      }
    }
  } catch (err) {
    console.warn("Could not play thunder sound:", err);
  }
}

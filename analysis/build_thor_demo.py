"""Build a self-contained, single-file demo of the Thor login page.

Embeds the sky, hammer, character artwork, and thunder audio as data URIs so the
resulting HTML can be opened directly from disk with no dev server.
"""
from pathlib import Path
import base64

ROOT = Path(__file__).resolve().parents[1]


def data_uri(path: Path, mime: str) -> str:
    return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode("ascii")


sky = data_uri(ROOT / "src/assets/thor/storm-sky.webp", "image/webp")
hammer = data_uri(ROOT / "src/assets/thor/storm-hammer.webp", "image/webp")
art = data_uri(ROOT / "image.jpg", "image/jpeg")
thunder = data_uri(ROOT / "src/assets/thunder-clap.mp3", "audio/mpeg")

HTML = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Todo — Thor Login Demo</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: #0b1116; }
  body { font-family: Inter, "Helvetica Neue", Arial, sans-serif; }

  /* demo-only chrome */
  .demo-bar {
    position: fixed; z-index: 50; top: 0; left: 0; right: 0; height: 34px;
    display: flex; align-items: center; justify-content: space-between;
    padding: 0 14px; background: #05090d; color: #8ea1ad;
    font-size: 11px; letter-spacing: .14em; text-transform: uppercase;
    border-bottom: 1px solid #1c2933;
  }
  .demo-bar b { color: #f1cf89; font-weight: 700; }
  .demo-bar button {
    border: 1px solid #3a4a56; background: #121b22; color: #d7e2e8;
    border-radius: 6px; padding: 4px 10px; font-size: 11px; cursor: pointer;
    letter-spacing: .06em; text-transform: uppercase;
  }
  .demo-bar button:hover { border-color: #f1cf89; color: #f1cf89; }
  .demo-top-space { height: 34px; }

  .thor-viewport {
    --ink: #f5f2ed; --muted: #bdcbd8; --gold: #f1cf89; --night: #10171c;
    position: relative; height: calc(100vh - 34px); isolation: isolate;
    overflow: hidden; color: var(--ink);
  }
  .thor-curtain, .thor-scroll { position: absolute; inset: 0; }
  .thor-curtain { background: var(--night); overflow: hidden; }
  .thor-scroll { overflow-y: auto; overscroll-behavior: contain; }
  .thor-sky, .thor-sheet-lightning { position: absolute; inset: -2%; pointer-events: none; }
  .thor-sky {
    background: #0b1826 url("__SKY__") center / cover no-repeat;
    animation: thor-cloud-drift 26s ease-in-out infinite alternate;
  }
  .thor-sheet-lightning {
    background: radial-gradient(ellipse at 12% 72%, #bce8ff87, transparent 38%),
      radial-gradient(ellipse at 95% 65%, #ffd98f77, transparent 36%);
    opacity: 0; mix-blend-mode: screen; animation: thor-distant-lightning 8.7s ease-out infinite;
  }
  .thor-layout { display: grid; grid-template-columns: 50% 50%; min-height: 100%; }
  .thor-landscape {
    position: sticky; top: 0; height: calc(100vh - 34px); min-width: 0;
    display: grid; place-items: center; pointer-events: none;
  }
  .thor-camera {
    position: relative; width: min(92%, 67vh, 670px); aspect-ratio: 1182 / 1330;
    animation: thor-hover 4.2s ease-in-out infinite;
  }
  .thor-actor { display: block; width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 7px 9px #06112088); }
  .thor-torso, .thor-arm, .thor-wrist { transform-box: view-box; }
  .thor-torso { transform-origin: 625px 1550px; }
  .thor-arm { transform-origin: 467px 1438px; }
  .thor-wrist { transform-origin: 336px 1648px; }
  .thor-wordmark {
    position: absolute; z-index: 1; top: clamp(22px, 4vw, 55px); left: clamp(22px, 4vw, 60px);
    display: flex; gap: 10px; align-items: center; font-size: 24px; font-weight: 650;
    letter-spacing: -1px; color: #fff; text-shadow: 0 1px 12px #10212d;
  }
  .thor-wordmark svg { width: 28px; height: 28px; padding: 4px; border: 1.5px solid currentColor; border-radius: 8px; }
  .thor-main { position: relative; display: grid; place-items: center; padding: 88px clamp(24px, 4vw, 72px); }
  .thor-sound {
    position: absolute; right: clamp(24px, 4vw, 62px); top: clamp(24px, 4vw, 55px);
    display: flex; align-items: center; gap: 9px; border: 1px solid #4d5961; border-radius: 99px;
    background: #162027; color: #d2d9dd; padding: 8px 14px; font-size: 12px; cursor: pointer;
    transition: all .2s ease;
  }
  .thor-sound:hover { background: #1f2d37; border-color: #72828e; }
  .thor-sound.sound-on { border-color: #10b981; color: #a7f3d0; box-shadow: 0 0 14px rgba(16,185,129,.25); }
  .thor-sound.sound-off { border-color: #4b5563; color: #9ca3af; opacity: .8; }
  .thor-sound.sound-off .thor-meter i { background: #6b7280; }
  .thor-meter { height: 13px; display: flex; gap: 2px; align-items: center; }
  .thor-meter i { width: 2px; height: 5px; background: var(--gold); border-radius: 3px; }
  .thor-meter i:nth-child(2) { height: 12px; }
  .thor-meter i:nth-child(3) { height: 8px; }
  .thor-sound[aria-pressed="false"] i { height: 2px; }
  .thor-panel {
    width: min(100%, 470px); padding: clamp(24px, 3vw, 46px);
    background: linear-gradient(150deg, #102234e8, #081421e6);
    border: 1px solid #c4e5ff48; border-radius: 16px;
    box-shadow: 0 20px 68px #030b1340, inset 0 1px #d2edff12;
  }
  .thor-panel h1 {
    margin: 0; font: 400 clamp(44px, 4.25vw, 65px)/1.02 "Baskerville", "Times New Roman", serif;
    letter-spacing: -.055em; text-wrap: balance;
  }
  .thor-intro { color: var(--muted); margin: 14px 0 36px; font-size: 15px; line-height: 1.55; }
  .auth-form { display: flex; flex-direction: column; gap: 19px; }
  .field { display: flex; flex-direction: column; gap: 8px; }
  .field > span { color: #e0e3e5; font-weight: 550; font-size: 13px; }
  .field input {
    color: var(--ink); padding: 14px; border-radius: 7px; background: #182127;
    border: 1px solid #49555e; min-width: 0; font-size: 16px; width: 100%;
  }
  .field input::placeholder { color: #9eaab3; }
  .field input:focus { outline: none; border-color: var(--gold); box-shadow: 0 0 0 3px #eac39420; }
  .auth-submit {
    display: flex; justify-content: space-between; align-items: center; padding: 13px 17px;
    min-height: 48px; border-radius: 7px; border: 1px solid var(--gold);
    background: var(--gold); color: #24201a; box-shadow: none;
    font-size: 15px; font-weight: 650; cursor: pointer;
  }
  .auth-submit:hover { background: #f2d3ad; box-shadow: none; }
  .auth-submit span { font-size: 20px; line-height: .8; }
  .thor-switch { margin: 24px 0 0; color: var(--muted); font-size: 14px; }
  .thor-switch button { border: 0; padding: 3px; color: var(--gold); background: transparent; cursor: pointer; font-weight: 600; }
  .thor-switch button:hover { text-decoration: underline; }
  .thor-note { border-top: 1px solid #354048; margin: 27px 0 0; padding-top: 17px; font-size: 12px; color: #a0abb2; line-height: 1.55; }
  .thor-arcs { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .thor-flight {
    position: absolute; left: 0; top: 0; width: clamp(110px, 15vw, 260px);
    opacity: 0; pointer-events: none; transform-origin: 82% 50%;
  }
  .thor-flight img { display: block; width: 100%; filter: drop-shadow(0 0 7px #c5ecffad); }
  .thor-status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .demo-hint {
    margin-top: 18px; padding: 10px 12px; border: 1px dashed #43606e; border-radius: 8px;
    color: #9fb3c0; font-size: 12px; line-height: 1.5;
  }

  @keyframes thor-cloud-drift { to { transform: translateX(.75%) scale(1.025); } }
  @keyframes thor-distant-lightning {
    0%, 39%, 51%, 100% { opacity: 0; }
    41% { opacity: .23; }
    45% { opacity: .04; }
    47% { opacity: .14; }
  }
  @keyframes thor-hover {
    0%, 100% { transform: translate3d(-.6%, 2%, 0) rotate(-1.4deg); }
    50% { transform: translate3d(.6%, -2%, 0) rotate(1deg); }
  }
  .thor-throw .thor-curtain { animation: thor-pull 900ms cubic-bezier(.55,.03,.23,1) 740ms both; }
  .thor-throw .thor-camera { animation-play-state: paused; }
  .thor-throw .thor-torso { animation: thor-lunge 650ms ease-in-out both; }
  .thor-throw .thor-arm { animation: thor-swing 590ms cubic-bezier(.36,.01,.23,1) both; }
  .thor-throw .thor-wrist { animation: thor-flick 355ms ease-in-out both; }
  .thor-released .thor-held-hammer { visibility: hidden; }
  .thor-released .thor-flight { animation: thor-flight 385ms linear both; }
  .thor-throw .thor-panel { animation: thor-impact 200ms ease-out 740ms both; }
  @keyframes thor-lunge {
    0% { transform: none; }
    32% { transform: translate(-18px, -8px) rotate(-7deg); }
    58% { transform: translate(35px, -12px) rotate(8deg); }
    100% { transform: translate(24px, -8px) rotate(5deg); }
  }
  @keyframes thor-swing {
    0% { transform: rotate(0); }
    38% { transform: rotate(51deg); }
    60% { transform: rotate(-125deg); }
    78% { transform: rotate(-137deg); }
    100% { transform: rotate(-118deg); }
  }
  @keyframes thor-flick {
    0%, 50% { transform: rotate(0); }
    100% { transform: rotate(-105deg); }
  }
  @keyframes thor-flight {
    from { opacity: 1; width: var(--release-width); transform: translate(var(--hand-x), var(--hand-y)) translate(-82%, -50%) rotate(7deg); }
    to { opacity: 1; width: clamp(100px, 14vw, 220px); transform: translate(var(--impact-x), var(--impact-y)) translate(-82%, -50%) rotate(365deg); }
  }
  @keyframes thor-impact { 32% { transform: translateX(5px) rotate(.35deg); } }
  @keyframes thor-pull { from { transform: translateX(0); } to { transform: translateX(100%); } }

  .demo-done {
    position: absolute; inset: 0; z-index: 20; display: none;
    place-items: center; text-align: center; background: #0c1620f2;
  }
  .demo-done.show { display: grid; animation: fadeIn .4s ease both; }
  .demo-done div { max-width: 420px; padding: 30px; }
  .demo-done h2 { color: #f1cf89; font: 400 42px/1.1 "Baskerville", "Times New Roman", serif; margin: 0 0 12px; }
  .demo-done p { color: #bdcbd8; line-height: 1.6; }
  .demo-done button {
    margin-top: 16px; border: 1px solid #f1cf89; background: transparent; color: #f1cf89;
    border-radius: 8px; padding: 11px 22px; cursor: pointer; font-size: 14px;
  }
  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

  @media (max-height: 780px) and (min-width: 691px) {
    .thor-main { padding-top: 34px; padding-bottom: 34px; }
    .thor-panel { padding: 24px 30px; }
    .thor-panel h1 { font-size: clamp(38px, 3.6vw, 52px); }
    .thor-intro { margin: 10px 0 22px; }
    .thor-note { margin-top: 18px; padding-top: 12px; }
    .demo-hint { margin-top: 12px; padding: 8px 10px; }
  }
  @media (max-width: 690px) {
    .thor-scroll { overflow: hidden; }
    .thor-sky { background-position: 23% center; }
    .thor-layout { height: 100%; grid-template-columns: 1fr; grid-template-rows: clamp(145px, 31vh, 285px) minmax(0, 1fr); }
    .thor-landscape { position: relative; height: 100%; display: flex; justify-content: center; align-items: flex-end; }
    .thor-camera { width: auto; height: 92%; }
    .thor-wordmark { top: 18px; left: 20px; font-size: 21px; }
    .thor-main { display: block; overflow-y: auto; padding: 8px 14px 26px; }
    .thor-panel { margin: 0 auto; padding: 22px; }
    .thor-panel h1 { font-size: 42px; }
    .thor-intro { margin: 8px 0 20px; }
    .thor-sound { position: fixed; z-index: 2; top: 48px; right: 18px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .thor-viewport *, .demo-done { animation: none !important; }
  }
</style>
</head>
<body>
<div class="demo-bar">
  <span><b>DEMO</b> &nbsp;·&nbsp; Thor login experience</span>
  <button type="button" id="resetBtn">Replay animation</button>
</div>
<div class="demo-top-space"></div>

<div class="thor-viewport" id="viewport">
  <div class="thor-curtain" id="curtain">
    <div class="thor-sky" aria-hidden="true"></div>
    <div class="thor-sheet-lightning" aria-hidden="true"></div>
    <div class="thor-scroll">
      <div class="thor-layout">
        <aside class="thor-landscape">
          <div class="thor-camera">
            <svg class="thor-actor" viewBox="0 0 1182 1330" aria-hidden="true">
              <defs>
                <image id="thor-source-art" href="__ART__" width="1200" height="2133" />
                <clipPath id="thor-body-mask">
                  <path d="M401 1010 Q413 925 473 889 Q527 847 568 852 Q599 843 630 850 Q671 840 698 868 Q740 880 767 918 Q813 964 811 1011 Q846 1053 826 1104 Q854 1128 877 1106 Q906 1081 882 1062 Q925 1070 900 1122 Q945 1063 982 1093 Q946 1081 923 1122 Q892 1161 925 1150 Q986 1108 1017 1151 Q1038 1172 1027 1201 Q1016 1159 979 1163 Q1014 1185 1020 1224 Q1031 1260 1045 1219 Q1045 1261 1013 1270 Q995 1298 951 1297 Q966 1319 993 1308 Q974 1332 936 1324 Q943 1344 959 1344 Q946 1364 916 1359 L926 1406 Q940 1471 1003 1547 L1121 1652 Q1172 1699 1169 1758 Q1165 1818 1124 1871 Q1126 1807 1091 1768 Q1054 1725 1028 1748 Q1008 1765 998 1801 Q978 1856 920 1859 Q886 1858 839 1845 L823 1883 Q826 1935 842 1964 Q864 1974 866 1998 L866 2012 Q856 2032 805 2025 Q763 2023 760 2009 L757 1983 L736 1931 Q708 1907 693 1881 L656 1869 L595 1853 Q580 1890 556 1919 L547 1968 Q548 1983 532 1991 Q491 2007 434 2007 Q402 2008 400 1996 L401 1980 Q408 1962 449 1953 L469 1936 Q473 1903 470 1866 L454 1853 Q414 1834 393 1862 Q376 1885 372 1931 Q341 1901 327 1863 Q318 1811 348 1762 L389 1701 Q421 1644 443 1590 L456 1515 L451 1455 Q428 1441 428 1401 L419 1368 Q429 1344 465 1334 Q441 1333 418 1322 Q389 1314 394 1279 Q381 1301 391 1322 Q369 1305 380 1261 Q398 1221 405 1198 Q369 1178 365 1141 Q362 1106 385 1057 Z" />
                </clipPath>
                <clipPath id="thor-arm-mask">
                  <path d="M447 1418 Q460 1399 480 1410 Q505 1426 494 1469 Q487 1502 468 1542 L429 1601 Q421 1637 392 1667 L379 1678 Q365 1709 346 1706 L333 1701 Q322 1701 314 1688 Q301 1687 297 1674 Q282 1669 280 1653 Q276 1642 285 1632 Q291 1623 307 1620 Q311 1600 325 1594 Q342 1589 358 1597 L373 1591 Q387 1553 404 1536 L422 1518 Q416 1483 425 1458 Z" />
                </clipPath>
              </defs>
              <g transform="translate(-34 -726)">
                <g class="thor-torso">
                  <use href="#thor-source-art" clip-path="url(#thor-body-mask)" />
                  <g class="thor-arm">
                    <g class="thor-wrist">
                      <g transform="translate(336 1648) rotate(-132)">
                        <image class="thor-held-hammer" href="__HAMMER__" x="-133" y="-59" width="348" height="118" />
                        <circle id="launchPoint" cx="153" cy="0" r="1" fill="transparent" />
                      </g>
                    </g>
                    <use href="#thor-source-art" clip-path="url(#thor-arm-mask)" />
                  </g>
                </g>
              </g>
            </svg>
          </div>
          <div class="thor-wordmark">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>
            Todo
          </div>
        </aside>

        <main class="thor-main">
          <button class="thor-sound sound-on" id="soundBtn" type="button" aria-pressed="true">
            <span aria-hidden="true" class="thor-meter"><i></i><i></i><i></i><i></i></span>
            <span id="soundLabel">⚡ Sound: ON</span>
          </button>

          <section class="thor-panel" id="panel">
            <h1 id="heading">Welcome back.</h1>
            <p class="thor-intro" id="intro">Log in to your tasks and deadlines.</p>
            <form class="auth-form" id="loginForm">
              <label class="field">
                <span id="emailLabel">Email or mobile number</span>
                <input id="email" type="text" autocomplete="username" placeholder="you@example.com">
              </label>
              <label class="field">
                <span>Password</span>
                <input id="password" type="password" autocomplete="current-password" placeholder="••••••••">
              </label>
              <button class="auth-submit" type="submit"><span id="submitLabel">Log in</span><span>→</span></button>
            </form>
            <p class="thor-switch"><span id="switchText">New here?</span>
              <button type="button" id="switchBtn">Create an account</button>
            </p>
            <p class="thor-note">Your account and tasks are stored on this computer.</p>
            <div class="demo-hint">Demo only — no data is sent anywhere. Enter anything and press <b>Log in</b> to play the hammer-throw animation.</div>
          </section>
        </main>
      </div>
    </div>
    <canvas class="thor-arcs" id="arcs" aria-hidden="true"></canvas>
    <div class="thor-flight" aria-hidden="true"><img src="__HAMMER__" alt=""></div>
  </div>
  <span class="thor-status" id="status">Opening your tasks…</span>

  <div class="demo-done" id="done">
    <div>
      <h2>Animation complete.</h2>
      <p>That is the full sequence: Thor winds up, launches Mjolnir, lightning strikes the panel, and the storm curtain pulls away to reveal the tasks page.</p>
      <button type="button" id="againBtn">Replay from the start</button>
    </div>
  </div>
</div>

<audio id="thunder" preload="auto" src="__THUNDER__"></audio>

<script>
(function () {
  var viewport = document.getElementById("viewport");
  var curtain = document.getElementById("curtain");
  var panel = document.getElementById("panel");
  var launchPoint = document.getElementById("launchPoint");
  var arcs = document.getElementById("arcs");
  var status = document.getElementById("status");
  var done = document.getElementById("done");
  var thunder = document.getElementById("thunder");
  var soundOn = true;
  var busy = false;
  var timers = [];
  var stopBolt = null;

  document.getElementById("soundBtn").addEventListener("click", function () {
    soundOn = !soundOn;
    var btn = document.getElementById("soundBtn");
    btn.classList.toggle("sound-on", soundOn);
    btn.classList.toggle("sound-off", !soundOn);
    btn.setAttribute("aria-pressed", String(soundOn));
    document.getElementById("soundLabel").textContent = soundOn ? "⚡ Sound: ON" : "🔇 Sound: OFF";
    if (soundOn) { try { thunder.load(); thunder.currentTime = 0; } catch (e) {} }
    else { try { thunder.pause(); } catch (e) {} }
  });

  var signup = false;
  document.getElementById("switchBtn").addEventListener("click", function () {
    signup = !signup;
    document.getElementById("heading").textContent = signup ? "Create an account." : "Welcome back.";
    document.getElementById("intro").textContent = signup ? "Keep your tasks and deadlines in one place." : "Log in to your tasks and deadlines.";
    document.getElementById("emailLabel").textContent = signup ? "Email address" : "Email or mobile number";
    document.getElementById("submitLabel").textContent = signup ? "Create account" : "Log in";
    document.getElementById("switchText").textContent = signup ? "Already have an account?" : "New here?";
    document.getElementById("switchBtn").textContent = signup ? "Log in" : "Create an account";
  });

  function drawLightning(canvas, hand, impact) {
    var ctx = canvas.getContext("2d");
    if (!ctx) return function () {};
    var rect = canvas.getBoundingClientRect();
    var width = rect.width, height = rect.height;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr; canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    function bolt(from, to, count, spread, lineWidth) {
      ctx.beginPath(); ctx.moveTo(from.x, from.y);
      for (var i = 1; i <= count; i++) {
        var t = i / count;
        var jitter = Math.sin(t * Math.PI) * spread;
        ctx.lineTo(from.x + (to.x - from.x) * t + (Math.random() - .5) * jitter,
                   from.y + (to.y - from.y) * t + (Math.random() - .5) * jitter);
      }
      ctx.lineWidth = lineWidth; ctx.stroke();
    }
    var frame, start = performance.now();
    function draw(now) {
      var elapsed = now - start;
      ctx.clearRect(0, 0, width, height);
      if (elapsed > 685) return;
      var progress = Math.min(elapsed / 385, 1);
      var head = { x: hand.x + (impact.x - hand.x) * progress, y: hand.y + (impact.y - hand.y) * progress };
      ctx.globalAlpha = Math.min(progress * 8, 1) * Math.min((685 - elapsed) / 300, 1);
      ctx.strokeStyle = "#e4f8ff"; ctx.shadowColor = "#78bcff"; ctx.shadowBlur = 13;
      bolt(hand, head, 32, 24, 2.2);
      bolt({ x: head.x - width * .18, y: -12 }, head, 31, 55, 1.6);
      bolt({ x: head.x - width * .25, y: head.y * .18 }, { x: head.x - width * .09, y: head.y * .5 }, 14, 24, .9);
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return function () { cancelAnimationFrame(frame); };
  }

  function clear() {
    timers.forEach(clearTimeout); timers = [];
    if (stopBolt) { stopBolt(); stopBolt = null; }
    viewport.classList.remove("thor-throw", "thor-released");
    done.classList.remove("show");
    status.textContent = "Opening your tasks…";
    busy = false;
    arcs.getContext("2d").clearRect(0, 0, arcs.width, arcs.height);
  }

  function play() {
    if (busy) return;
    busy = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      done.classList.add("show"); busy = false; return;
    }
    if (soundOn) { try { thunder.currentTime = 0; thunder.volume = .9; thunder.play().catch(function(){}); } catch (e) {} }
    viewport.classList.add("thor-throw");
    timers.push(setTimeout(function () {
      var point = launchPoint.getBoundingClientRect();
      var target = panel.getBoundingClientRect();
      var hand = { x: point.left + point.width / 2, y: point.top + point.height / 2 };
      var impact = {
        x: target.left + target.width * .73,
        y: Math.min(innerHeight * .8, Math.max(innerHeight * .3, target.top + target.height * .53))
      };
      viewport.style.setProperty("--hand-x", hand.x + "px");
      viewport.style.setProperty("--hand-y", hand.y + "px");
      viewport.style.setProperty("--impact-x", impact.x + "px");
      viewport.style.setProperty("--impact-y", impact.y + "px");
      viewport.style.setProperty("--release-width", (point.width * 174) + "px");
      viewport.classList.add("thor-released");
      stopBolt = drawLightning(arcs, hand, impact);
    }, 355));
    timers.push(setTimeout(function () { done.classList.add("show"); busy = false; }, 1750));
  }

  document.getElementById("loginForm").addEventListener("submit", function (e) { e.preventDefault(); play(); });
  document.getElementById("againBtn").addEventListener("click", clear);
  document.getElementById("resetBtn").addEventListener("click", clear);
})();
</script>
</body>
</html>
"""

out = ROOT / "thor-login-demo.html"
out.write_text(
    HTML.replace("__SKY__", sky)
        .replace("__HAMMER__", hammer)
        .replace("__ART__", art)
        .replace("__THUNDER__", thunder)
)
print(f"Wrote {out} ({out.stat().st_size / 1024:.0f} KB)")

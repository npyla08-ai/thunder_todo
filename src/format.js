const dtf = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function formatDate(ts) {
  if (!ts) return "";
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return "";
  try {
    return dtf.format(new Date(n));
  } catch {
    return "";
  }
}

/** 00:04:32 or 2d 03:14:15 — for live timers */
export function formatStopwatch(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n)) return "00:00:00";
  let s = Math.max(0, Math.floor(n / 1000));
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  const p = num => String(num).padStart(2, "0");
  return (d > 0 ? d + "d " : "") + p(h) + ":" + p(m) + ":" + p(s);
}

/** 3h 12m 40s — for total time taken in the archive */
export function formatDuration(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return "0s";
  let s = Math.max(0, Math.floor(n / 1000));
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  const parts = [];
  if (d) parts.push(d + "d");
  if (h) parts.push(h + "h");
  if (m) parts.push(m + "m");
  if (s || parts.length === 0) parts.push(s + "s");
  return parts.slice(0, 3).join(" ");
}

/** epoch ms -> value for an <input type="datetime-local"> (local time) */
export function toLocalInputValue(ms) {
  if (!ms) return "";
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return "";
  const d = new Date(n);
  if (isNaN(d.getTime())) return "";
  const p = num => String(num).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

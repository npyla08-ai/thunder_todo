import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

let db = { users: [], sessions: [], tasks: [], invites: [], taskHistory: [], moodLogs: [], diaryEntries: [], teamActivities: [] };

/** Normalized task text used to spot "the same task added again". */
export function textKey(text) {
  return String(text ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/** Deadlines are compared to the minute (the datetime-local input resolution). */
export function deadlineKey(ms) {
  const n = Number(ms);
  return Number.isFinite(n) && n > 0 ? Math.floor(n / 60000) : null;
}

export function buildHistoryEntry(task) {
  return {
    id: `h_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    userId: task.userId,
    taskId: task.id,
    text: task.text,
    textKey: textKey(task.text),
    deadline: task.deadline ?? null,
    deadlineKey: deadlineKey(task.deadline),
    createdAt: task.createdAt,
    completedAt: task.completedAt ?? null,
    outcome: task.completed
      ? task.deadline && task.completedAt > task.deadline
        ? "completed_late"
        : "completed_on_time"
      : "pending"
  };
}

function normalize(parsed) {
  const next = {
    users: Array.isArray(parsed?.users) ? parsed.users : [],
    sessions: Array.isArray(parsed?.sessions) ? parsed.sessions : [],
    tasks: Array.isArray(parsed?.tasks) ? parsed.tasks : [],
    invites: Array.isArray(parsed?.invites) ? parsed.invites : [],
    taskHistory: Array.isArray(parsed?.taskHistory) ? parsed.taskHistory : [],
    moodLogs: Array.isArray(parsed?.moodLogs) ? parsed.moodLogs : [],
    diaryEntries: Array.isArray(parsed?.diaryEntries) ? parsed.diaryEntries : [],
    teamActivities: Array.isArray(parsed?.teamActivities) ? parsed.teamActivities : []
  };

  // Back-fill history for tasks created before this feature existed.
  const seen = new Set(next.taskHistory.map(h => h.taskId).filter(Boolean));
  next.tasks.forEach(task => {
    if (!seen.has(task.id)) next.taskHistory.push(buildHistoryEntry(task));
  });

  return next;
}

export function loadDb() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      db = normalize(JSON.parse(fs.readFileSync(DB_FILE, "utf8")));
    }
  } catch (err) {
    console.error("Failed to load database, starting empty:", err.message);
    db = { users: [], sessions: [], tasks: [], invites: [], taskHistory: [], moodLogs: [], diaryEntries: [], teamActivities: [] };
  }
  return db;
}

export function getDb() {
  return db;
}

export function saveDb() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    try {
      fs.renameSync(tmp, DB_FILE);
    } catch {
      fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
      try { fs.unlinkSync(tmp); } catch {}
    }
  } catch (err) {
    console.error("Failed to save database:", err.message);
  }
}

// Client-side local storage engine for persistent serverless operation
import delayModelData from "../server/data/task-delay-model.json";
import shiftModelData from "../server/data/task-shift-model.json";

const DB_KEY = "thunder_todo_db_v2";
const DEFAULT_CATEGORIES = ["Gym", "Office Work", "Household", "Study", "Errands", "Health", "Personal"];

function makeId(prefix = "") {
  return prefix + Math.random().toString(36).slice(2, 11) + Date.now().toString(36).slice(-4);
}

export function normalizeIdentifier(input) {
  const raw = String(input || "").trim();
  if (!raw) return { ok: false, error: "Email or mobile number is required." };

  if (raw.includes("@")) {
    const email = raw.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, error: "Please enter a valid email address." };
    }
    return { ok: true, value: email, type: "email" };
  }

  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 7 || digits.length > 15) {
    return { ok: false, error: "Please enter a valid mobile number (7–15 digits) or an email address." };
  }
  let normalizedDigits = digits;
  if (digits.length === 11 && digits.startsWith("0")) {
    normalizedDigits = digits.slice(1);
  } else if (digits.length === 12 && digits.startsWith("91")) {
    normalizedDigits = digits.slice(2);
  }
  return { ok: true, value: normalizedDigits, type: "mobile" };
}

async function hashPassword(password, salt) {
  salt = salt || makeId("salt_");
  if (typeof crypto !== "undefined" && crypto.subtle) {
    try {
      const enc = new TextEncoder();
      const hashBuffer = await crypto.subtle.digest("SHA-256", enc.encode(`${salt}:${password}`));
      const hashHex = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
      return `sha256$${salt}$${hashHex}`;
    } catch {}
  }
  // Fallback simple hash
  let h = 0;
  for (let i = 0; i < password.length; i++) {
    h = (Math.imul(31, h) + password.charCodeAt(i)) | 0;
  }
  return `simple$${salt}$${Math.abs(h)}`;
}

async function verifyPassword(password, storedHash) {
  if (!storedHash) return false;
  const parts = String(storedHash).split("$");
  if (parts[0] === "sha256") {
    const [, salt] = parts;
    const computed = await hashPassword(password, salt);
    return computed === storedHash;
  }
  if (parts[0] === "simple") {
    const [, salt] = parts;
    const computed = await hashPassword(password, salt);
    return computed === storedHash;
  }
  return false;
}

function getInitialState() {
  return {
    users: [
      {
        id: "u_24dd7ae079936ccddb",
        name: "Nikhil",
        identifier: "7993740335",
        identifierType: "mobile",
        categories: [...DEFAULT_CATEGORIES],
        preferences: {
          likesBikeRides: true,
          favoriteFoods: "biryani",
          likesOutdoorEating: true,
          sadActivities: "listning to music",
          happyActivities: "going for a ride",
          specialInterests: ""
        },
        createdAt: 1794805727971
      }
    ],
    sessions: [],
    tasks: [],
    moodLogs: [],
    diaryEntries: [],
    invites: [],
    teamActivities: [],
    taskHistory: []
  };
}

function loadDB() {
  if (typeof localStorage === "undefined") return getInitialState();
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  const init = getInitialState();
  saveDB(init);
  return init;
}

function saveDB(db) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {}
}

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    identifier: u.identifier,
    identifierType: u.identifierType,
    createdAt: u.createdAt,
    preferences: u.preferences || null
  };
}

export async function handleLocalApi(path, { method = "GET", body, token } = {}) {
  const db = loadDB();
  const m = method.toUpperCase();

  // Helper to authenticate user
  function getAuthUser() {
    if (!token) {
      const err = new Error("Not signed in.");
      err.status = 401;
      throw err;
    }
    const session = db.sessions.find(s => s.token === token);
    const user = session && db.users.find(u => u.id === session.userId);
    if (!user) {
      const err = new Error("Not signed in.");
      err.status = 401;
      throw err;
    }
    return user;
  }

  /* ---------------- Auth ---------------- */
  if (path === "/auth/signup" && m === "POST") {
    const { name, identifier, password } = body || {};
    const id = normalizeIdentifier(identifier);
    if (!id.ok) {
      const err = new Error(id.error);
      err.status = 400;
      throw err;
    }
    if (typeof password !== "string" || password.length < 6) {
      const err = new Error("Password must be at least 6 characters.");
      err.status = 400;
      throw err;
    }

    const existing = db.users.find(u => {
      const un = normalizeIdentifier(u.identifier);
      return un.ok && un.value === id.value;
    });

    if (existing) {
      if (!existing.passwordHash) {
        existing.passwordHash = await hashPassword(password);
        if (name) existing.name = String(name || "").trim().slice(0, 60) || id.value;
        const sessionToken = makeId("tok_") + makeId();
        db.sessions.push({ token: sessionToken, userId: existing.id, createdAt: Date.now() });
        saveDB(db);
        return { token: sessionToken, user: publicUser(existing) };
      }
      const err = new Error("An account with that email/mobile already exists. Try logging in.");
      err.status = 409;
      throw err;
    }

    const passwordHash = await hashPassword(password);
    const user = {
      id: makeId("u_"),
      name: String(name || "").trim().slice(0, 60) || id.value,
      identifier: id.value,
      identifierType: id.type,
      categories: [...DEFAULT_CATEGORIES],
      passwordHash,
      preferences: null,
      createdAt: Date.now()
    };
    db.users.push(user);
    const sessionToken = makeId("tok_") + makeId();
    db.sessions.push({ token: sessionToken, userId: user.id, createdAt: Date.now() });
    saveDB(db);
    return { token: sessionToken, user: publicUser(user) };
  }

  if (path === "/auth/login" && m === "POST") {
    const { identifier, password } = body || {};
    const id = normalizeIdentifier(identifier);
    if (!id.ok) {
      const err = new Error(id.error);
      err.status = 400;
      throw err;
    }

    const user = db.users.find(u => {
      const un = normalizeIdentifier(u.identifier);
      return un.ok && un.value === id.value;
    });

    let valid = false;
    if (user) {
      if (user.passwordHash) {
        valid = await verifyPassword(password, user.passwordHash);
      } else {
        // If seeded without a verifiable password, allow first login and set password
        user.passwordHash = await hashPassword(password);
        valid = true;
      }
    }

    if (!user || !valid) {
      const err = new Error("Incorrect email/mobile or password.");
      err.status = 401;
      throw err;
    }

    const sessionToken = makeId("tok_") + makeId();
    db.sessions.push({ token: sessionToken, userId: user.id, createdAt: Date.now() });
    saveDB(db);
    return { token: sessionToken, user: publicUser(user) };
  }

  if (path === "/auth/me" && m === "GET") {
    const user = getAuthUser();
    return { user: publicUser(user) };
  }

  if (path === "/auth/logout" && m === "POST") {
    if (token) {
      db.sessions = db.sessions.filter(s => s.token !== token);
      saveDB(db);
    }
    return { ok: true };
  }

  /* ---------------- User Profile & Preferences ---------------- */
  if (path === "/user/profile" && m === "PUT") {
    const user = getAuthUser();
    const { name, identifier } = body || {};
    const cleanName = String(name || "").trim().slice(0, 60);
    if (!cleanName) {
      const err = new Error("Name cannot be empty.");
      err.status = 400;
      throw err;
    }
    const id = normalizeIdentifier(identifier);
    if (!id.ok) {
      const err = new Error(id.error);
      err.status = 400;
      throw err;
    }
    const conflict = db.users.some(u => u.id !== user.id && normalizeIdentifier(u.identifier).value === id.value);
    if (conflict) {
      const err = new Error("An account with that email or mobile number already exists.");
      err.status = 409;
      throw err;
    }
    user.name = cleanName;
    user.identifier = id.value;
    user.identifierType = id.type;
    saveDB(db);
    return { user: publicUser(user), message: "Profile updated successfully." };
  }

  if (path === "/user/password" && m === "PUT") {
    const user = getAuthUser();
    const { currentPassword, newPassword } = body || {};
    if (!currentPassword) {
      const err = new Error("Current password is required.");
      err.status = 400;
      throw err;
    }
    if (user.passwordHash && !(await verifyPassword(currentPassword, user.passwordHash))) {
      const err = new Error("Current password is incorrect.");
      err.status = 400;
      throw err;
    }
    if (typeof newPassword !== "string" || newPassword.length < 6) {
      const err = new Error("New password must be at least 6 characters.");
      err.status = 400;
      throw err;
    }
    user.passwordHash = await hashPassword(newPassword);
    saveDB(db);
    return { ok: true, message: "Password updated successfully." };
  }

  if (path === "/user/preferences" && m === "GET") {
    const user = getAuthUser();
    return { preferences: user.preferences || null };
  }

  if (path === "/user/preferences" && m === "PUT") {
    const user = getAuthUser();
    user.preferences = { ...(user.preferences || {}), ...body, updatedAt: Date.now() };
    saveDB(db);
    return { preferences: user.preferences };
  }

  /* ---------------- Categories ---------------- */
  if (path === "/categories" && m === "GET") {
    const user = getAuthUser();
    return { categories: user.categories || DEFAULT_CATEGORIES };
  }

  if (path === "/categories" && m === "POST") {
    const user = getAuthUser();
    const cat = String(body?.category || "").trim().slice(0, 40);
    if (cat && !user.categories.includes(cat)) {
      user.categories.push(cat);
      saveDB(db);
    }
    return { categories: user.categories, category: cat };
  }

  /* ---------------- Tasks ---------------- */
  if (path === "/tasks" && m === "GET") {
    const user = getAuthUser();
    const userTasks = db.tasks.filter(t => t.userId === user.id);
    return { tasks: userTasks };
  }

  if (path === "/tasks" && m === "POST") {
    const user = getAuthUser();
    const { text, deadline, confirmed, category, priority, repeatDays, assignedTo, team } = body || {};
    const task = {
      id: makeId("t_"),
      userId: user.id,
      text: String(text || "").trim(),
      deadline: deadline ? Number(deadline) : null,
      confirmed: Boolean(confirmed),
      category: category || "Personal",
      priority: priority || "medium",
      repeatDays: Array.isArray(repeatDays) ? repeatDays : [],
      assignedTo: assignedTo || null,
      team: Boolean(team),
      progress: 0,
      notes: [],
      completed: false,
      completedAt: null,
      createdAt: Date.now()
    };
    db.tasks.push(task);
    saveDB(db);
    return { task };
  }

  if (path.startsWith("/tasks/") && m === "PATCH") {
    const user = getAuthUser();
    const parts = path.split("/");
    const taskId = parts[2];
    const task = db.tasks.find(t => t.id === taskId && t.userId === user.id);
    if (!task) {
      const err = new Error("Task not found.");
      err.status = 404;
      throw err;
    }
    if (body.text !== undefined) task.text = String(body.text).trim();
    if (body.deadline !== undefined) task.deadline = body.deadline ? Number(body.deadline) : null;
    if (body.category !== undefined) task.category = body.category;
    if (body.priority !== undefined) task.priority = body.priority;
    if (body.repeatDays !== undefined) task.repeatDays = body.repeatDays;
    if (body.completed !== undefined) {
      task.completed = Boolean(body.completed);
      task.completedAt = task.completed ? Date.now() : null;
    }
    saveDB(db);
    return { task };
  }

  if (path.startsWith("/tasks/") && m === "DELETE") {
    const user = getAuthUser();
    const parts = path.split("/");
    const taskId = parts[2];
    db.tasks = db.tasks.filter(t => !(t.id === taskId && t.userId === user.id));
    saveDB(db);
    return { ok: true };
  }

  if (path.endsWith("/progress") && m === "POST") {
    const user = getAuthUser();
    const taskId = path.split("/")[2];
    const task = db.tasks.find(t => t.id === taskId && t.userId === user.id);
    if (task) {
      task.progress = Math.min(100, Math.max(0, Number(body?.progress) || 0));
      if (body?.note) {
        if (!Array.isArray(task.notes)) task.notes = [];
        task.notes.unshift({ id: makeId("n_"), text: String(body.note).trim(), createdAt: Date.now() });
      }
      saveDB(db);
      return { task };
    }
    const err = new Error("Task not found.");
    err.status = 404;
    throw err;
  }

  if (path.includes("/notes") && m === "POST") {
    const user = getAuthUser();
    const taskId = path.split("/")[2];
    const task = db.tasks.find(t => t.id === taskId && t.userId === user.id);
    if (task) {
      if (!Array.isArray(task.notes)) task.notes = [];
      const note = { id: makeId("n_"), text: String(body?.text || "").trim(), createdAt: Date.now() };
      task.notes.unshift(note);
      saveDB(db);
      return { task, note };
    }
    const err = new Error("Task not found.");
    err.status = 404;
    throw err;
  }

  if (path.includes("/notes/") && m === "PATCH") {
    const user = getAuthUser();
    const [, , taskId, , noteId] = path.split("/");
    const task = db.tasks.find(t => t.id === taskId && t.userId === user.id);
    if (task && Array.isArray(task.notes)) {
      const note = task.notes.find(n => n.id === noteId);
      if (note) {
        note.text = String(body?.text || "").trim();
        saveDB(db);
        return { task, note };
      }
    }
    const err = new Error("Note not found.");
    err.status = 404;
    throw err;
  }

  if (path.includes("/notes/") && m === "DELETE") {
    const user = getAuthUser();
    const [, , taskId, , noteId] = path.split("/");
    const task = db.tasks.find(t => t.id === taskId && t.userId === user.id);
    if (task && Array.isArray(task.notes)) {
      task.notes = task.notes.filter(n => n.id !== noteId);
      saveDB(db);
      return { task };
    }
    return { ok: true };
  }

  if (path.endsWith("/revert") && m === "POST") {
    const user = getAuthUser();
    const taskId = path.split("/")[2];
    const task = db.tasks.find(t => t.id === taskId && t.userId === user.id);
    if (task) {
      task.completed = false;
      task.completedAt = null;
      if (body?.deadline) task.deadline = Number(body.deadline);
      saveDB(db);
      return { task };
    }
    const err = new Error("Task not found.");
    err.status = 404;
    throw err;
  }

  if (path === "/tasks/clear-archived" && m === "POST") {
    const user = getAuthUser();
    db.tasks = db.tasks.filter(t => !(t.userId === user.id && t.completed));
    saveDB(db);
    return { ok: true };
  }

  /* ---------------- Mood & Diary ---------------- */
  if (path === "/mood" && m === "POST") {
    const user = getAuthUser();
    const log = {
      id: makeId("m_"),
      userId: user.id,
      mood: body?.mood || "neutral",
      note: String(body?.note || "").trim(),
      createdAt: Date.now()
    };
    if (!Array.isArray(db.moodLogs)) db.moodLogs = [];
    db.moodLogs.unshift(log);
    saveDB(db);

    const prefs = user.preferences || {};
    const suggestions = [];
    if (log.mood === "sad" || log.mood === "stressed") {
      if (prefs.likesBikeRides) suggestions.push({ title: "🏍️ Refresh with a Ride", text: "Take a calming bike ride to clear your mind." });
      if (prefs.favoriteFoods) suggestions.push({ title: "🍲 Comfort Food", text: `Treat yourself to some delicious ${prefs.favoriteFoods}.` });
      if (prefs.sadActivities) suggestions.push({ title: "✨ Unwind", text: prefs.sadActivities });
    } else {
      if (prefs.happyActivities) suggestions.push({ title: "🎉 Celebrate", text: prefs.happyActivities });
      suggestions.push({ title: "📝 Capture the Moment", text: "Save a quick diary entry about what made you smile today!" });
    }
    return { log, suggestions };
  }

  if (path === "/mood/history" && m === "GET") {
    const user = getAuthUser();
    return { moodLogs: (db.moodLogs || []).filter(m => m.userId === user.id) };
  }

  if (path === "/diary" && m === "GET") {
    const user = getAuthUser();
    return { diaryEntries: (db.diaryEntries || []).filter(d => d.userId === user.id) };
  }

  if (path === "/diary" && m === "POST") {
    const user = getAuthUser();
    const entry = {
      id: makeId("d_"),
      userId: user.id,
      title: String(body?.title || "").trim() || "Untitled",
      text: String(body?.text || "").trim(),
      mood: body?.mood || "happy",
      createdAt: Date.now()
    };
    if (!Array.isArray(db.diaryEntries)) db.diaryEntries = [];
    db.diaryEntries.unshift(entry);
    saveDB(db);
    return { diaryEntry: entry };
  }

  if (path.startsWith("/diary/") && m === "PATCH") {
    const user = getAuthUser();
    const id = path.split("/")[2];
    const entry = (db.diaryEntries || []).find(d => d.id === id && d.userId === user.id);
    if (entry) {
      if (body?.title !== undefined) entry.title = String(body.title).trim();
      if (body?.text !== undefined) entry.text = String(body.text).trim();
      if (body?.mood !== undefined) entry.mood = body.mood;
      entry.updatedAt = Date.now();
      saveDB(db);
      return { diaryEntry: entry };
    }
    const err = new Error("Diary entry not found.");
    err.status = 404;
    throw err;
  }

  if (path.startsWith("/diary/") && m === "DELETE") {
    const user = getAuthUser();
    const id = path.split("/")[2];
    db.diaryEntries = (db.diaryEntries || []).filter(d => !(d.id === id && d.userId === user.id));
    saveDB(db);
    return { ok: true };
  }

  /* ---------------- Team stubs ---------------- */
  if (path === "/team/tasks") return { tasks: [] };
  if (path === "/team/invites") return { invites: [] };
  if (path.startsWith("/team/activities")) return { activities: [] };
  if (path.includes("/invites") && m === "POST") {
    const taskId = path.split("/")[2];
    const task = db.tasks.find(t => t.id === taskId);
    return { task, invited: body?.identifier || "Teammate" };
  }
  if (path.includes("/accept") && m === "POST") return { ok: true };
  if (path.includes("/decline") && m === "POST") return { ok: true };

  /* ---------------- Models & Predictions ---------------- */
  if (path === "/model/info") return { available: true, knownTasks: Object.keys(delayModelData?.tasks || {}).length };
  if (path === "/model/shift-info") return { available: true, ...(shiftModelData?.meta || {}) };

  if (path === "/tasks/deadline-check") {
    return { warning: false };
  }

  if (path === "/tasks/shift-prediction") {
    if (!shiftModelData) return { available: false };
    const due = Number(body?.deadline);
    const now = Date.now();
    if (!Number.isFinite(due) || due <= now) return { available: false, reason: "future_deadline_required" };

    const leadDays = (due - now) / 86400000;
    const [minLead, maxLead] = shiftModelData.meta?.leadDaysRange || [3, 21];
    const limitedRange = leadDays < minLead || leadDays > maxLead;
    const modelLeadDays = Math.max(minLead, Math.min(maxLead, leadDays));
    const name = String(body?.text || "").toLowerCase().replace(/\s*#\d+\b/g, "");
    const words = new Set(name.match(/[a-z]{3,}/g) || []);
    const weights = shiftModelData.weights || {};
    let score = (shiftModelData.intercept || 0) + (weights.lead_days || 0) * (modelLeadDays / 7);
    if (Array.isArray(body?.repeatDays) && body.repeatDays.length) score += weights.repeated || 0;
    let matchedWords = 0;
    for (const word of words) {
      const weight = weights[`word=${word}`];
      if (weight !== undefined) {
        score += weight;
        matchedWords++;
      }
    }
    const probability = 1 / (1 + Math.exp(-score));
    const threshold = shiftModelData.threshold || 0.5;
    return {
      available: true,
      willShift: probability >= threshold,
      probability: Math.round(probability * 1000) / 1000,
      threshold,
      limitedEvidence: limitedRange || matchedWords === 0,
      leadDays: Math.round(leadDays * 10) / 10
    };
  }

  return { ok: true };
}

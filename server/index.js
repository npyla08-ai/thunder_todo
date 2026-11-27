import express from "express";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { loadDb, getDb, saveDb, textKey, deadlineKey, buildHistoryEntry } from "./db.js";
import { hashPassword, verifyPassword, newToken, makeId, normalizeIdentifier } from "./auth.js";
import { modelInfo } from "./delayModel.js";
import { predictShift, shiftModelInfo } from "./shiftModel.js";

import { deadlineAdvice, latestMissedDeadline, rememberMissedPlan } from "./deadlineAdvice.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const PORT = Number(process.env.PORT) || 3001;
const DEFAULT_CATEGORIES = ["Gym", "Office Work", "Household", "Study", "Errands", "Health", "Personal"];

loadDb();
const db = getDb();

const app = express();
app.use(express.json({ limit: "64kb" }));

/* ------------------------------ helpers ------------------------------ */

function publicUser(u) {
  return {
    id: u.id,
    name: u.name,
    identifier: u.identifier,
    identifierType: u.identifierType,
    createdAt: u.createdAt,
    preferences: u.preferences || null
  };
}

function userById(id) {
  return db.users.find(u => u.id === id);
}

function isTaskOwner(task, userId) {
  return task.userId === userId;
}

function isAcceptedMember(task, userId) {
  return db.invites.some(i => i.taskId === task.id && i.toUserId === userId && i.status === "accepted");
}

function canAccessTask(task, userId) {
  return isTaskOwner(task, userId) || isAcceptedMember(task, userId);
}

function taskMembers(task) {
  return db.invites
    .filter(i => i.taskId === task.id && i.status !== "declined")
    .map(i => ({
      id: i.id,
      userId: i.toUserId,
      name: userById(i.toUserId)?.name || "Unknown",
      status: i.status
    }));
}

function publicTask(t, viewerId) {
  const team = !!t.team;
  const owner = userById(t.userId);

  return {
    id: t.id,
    text: t.text,
    category: t.category ?? "",
    repeatDays: Array.isArray(t.repeatDays) ? t.repeatDays : [],
    reminderTime: t.reminderTime ?? "",
    createdAt: t.createdAt,
    deadline: t.deadline ?? null,
    completed: !!t.completed,
    completedAt: t.completedAt ?? null,
    team,
    role: isTaskOwner(t, viewerId) ? "owner" : "member",
    owner: team ? { id: t.userId, name: owner?.name || "Unknown" } : null,
    members: team ? taskMembers(t) : [],
    progress: Array.isArray(t.progress)
      ? t.progress.map(p => ({
          percent: p.percent,
          at: p.at,
          by: p.by ?? null,
          note: p.note ?? null
        }))
      : [],
    notes: Array.isArray(t.notes)
      ? t.notes.map(n => ({
          id: n.id,
          text: n.text,
          createdAt: n.createdAt,
          updatedAt: n.updatedAt ?? null,
          by: n.by ?? null,
          updatedBy: n.updatedBy ?? null,
          progressPercent: n.progressPercent ?? null
        }))
      : [],
    revertedFrom: t.revertedFrom ?? null
  };
}

function auth(req, res, next) {
  const header = String(req.headers.authorization || "");
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const session = db.sessions.find(s => s.token === token);
  const user = session && db.users.find(u => u.id === session.userId);
  if (!user) return res.status(401).json({ error: "Not signed in." });
  req.user = user;
  req.token = token;
  next();
}

function createSession(userId) {
  const token = newToken();
  db.sessions.push({ token, userId, createdAt: Date.now() });

  // keep at most 20 active sessions per user
  const mine = db.sessions.filter(s => s.userId === userId);
  if (mine.length > 20) {
    const drop = new Set(mine.slice(0, mine.length - 20).map(s => s.token));
    db.sessions = db.sessions.filter(s => !drop.has(s.token));
  }

  saveDb();
  return token;
}

function validDeadline(value) {
  if (value === null || value === undefined || value === "") return { ok: true, value: null };
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return { ok: false, error: "Invalid deadline." };
  return { ok: true, value: Math.round(n) };
}

function validNoteText(value) {
  const text = String(value ?? "").trim();
  if (!text) return { ok: false, error: "Note text is required." };
  if (text.length > 300) return { ok: false, error: "Note is too long (max 300 characters)." };
  return { ok: true, value: text };
}

/* ------------------------- deadline intelligence ------------------------- */

function personalHistory(userId) {
  return db.taskHistory.filter(entry => entry.userId === userId);
}

function syncHistory(task) {
  const h = db.taskHistory.find(entry => entry.taskId === task.id);
  if (!h) return;
  h.text = task.text;
  h.textKey = textKey(task.text);
  h.deadline = task.deadline ?? null;
  h.deadlineKey = deadlineKey(task.deadline);
  h.completedAt = task.completedAt ?? null;
  if (task.completed) {
    h.outcome =
      task.deadline && task.completedAt > task.deadline ? "completed_late" : "completed_on_time";
  } else {
    h.outcome = "pending";
  }
}

/** Task that the signed-in user can see (owner or accepted member). */
function findAccessibleTask(req) {
  const task = db.tasks.find(t => t.id === req.params.id);
  if (!task || !canAccessTask(task, req.user.id)) return null;
  return task;
}

function resolveInvitee(identifier, ownerId) {
  const id = normalizeIdentifier(identifier);
  if (!id.ok) return { ok: false, status: 400, error: id.error };

  const target = db.users.find(u => u.identifier === id.value);
  if (!target) {
    return { ok: false, status: 404, error: "No account found with that email/mobile number." };
  }
  if (target.id === ownerId) {
    return { ok: false, status: 400, error: "You can't invite yourself." };
  }
  return { ok: true, user: target };
}

function addInvite(task, target, fromUserId) {
  // replace any old declined invite for the same person
  db.invites = db.invites.filter(
    i => !(i.taskId === task.id && i.toUserId === target.id && i.status === "declined")
  );
  db.invites.push({
    id: makeId("i_"),
    taskId: task.id,
    fromUserId,
    toUserId: target.id,
    status: "pending",
    createdAt: Date.now(),
    respondedAt: null
  });
}

function removeTaskCascade(taskId) {
  db.tasks = db.tasks.filter(t => t.id !== taskId);
  db.invites = db.invites.filter(i => i.taskId !== taskId);
  if (Array.isArray(db.teamActivities)) {
    db.teamActivities = db.teamActivities.filter(a => a.taskId !== taskId);
  }
}

function recordTeamActivity(task, actor, type, message) {
  if (!task || !task.team) return null;
  if (!Array.isArray(db.teamActivities)) db.teamActivities = [];

  const acceptedMembers = (Array.isArray(db.invites) ? db.invites : [])
    .filter(i => i.taskId === task.id && i.status === "accepted")
    .map(i => i.toUserId);
  const recipientIds = Array.from(new Set([task.userId, ...acceptedMembers]));

  const activity = {
    id: makeId("act_"),
    taskId: task.id,
    taskText: task.text,
    userId: actor.id,
    userName: actor.name,
    type,
    message,
    createdAt: Date.now(),
    recipients: recipientIds
  };

  db.teamActivities.push(activity);
  if (db.teamActivities.length > 200) {
    db.teamActivities = db.teamActivities.slice(-200);
  }
  saveDb();
  return activity;
}

/* ------------------------------ auth routes ------------------------------ */

app.post("/api/auth/signup", (req, res) => {
  const { name, identifier, password } = req.body || {};

  const id = normalizeIdentifier(identifier);
  if (!id.ok) return res.status(400).json({ error: id.error });

  if (typeof password !== "string" || password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters." });
  }
  if (password.length > 200) {
    return res.status(400).json({ error: "Password is too long." });
  }
  if (db.users.some(u => u.identifier === id.value)) {
    return res.status(409).json({ error: "An account with that email/mobile already exists. Try logging in." });
  }

  const displayName =
    String(name || "").trim().slice(0, 60) ||
    (id.type === "email" ? id.value.split("@")[0] : id.value.slice(-4));

  const user = {
    id: makeId("u_"),
    name: displayName,
    identifier: id.value,
    identifierType: id.type,
    categories: [...DEFAULT_CATEGORIES],
    passwordHash: hashPassword(password),
    createdAt: Date.now()
  };

  db.users.push(user);
  const token = createSession(user.id);
  res.status(201).json({ token, user: publicUser(user) });
});

app.post("/api/auth/login", (req, res) => {
  const { identifier, password } = req.body || {};

  const id = normalizeIdentifier(identifier);
  if (!id.ok) return res.status(400).json({ error: id.error });

  const user = db.users.find(u => u.identifier === id.value);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: "Incorrect email/mobile or password." });
  }

  const token = createSession(user.id);
  res.json({ token, user: publicUser(user) });
});

app.get("/api/auth/me", auth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.post("/api/auth/logout", auth, (req, res) => {
  db.sessions = db.sessions.filter(s => s.token !== req.token);
  saveDb();
  res.json({ ok: true });
});

/* ------------------------- user preferences routes ------------------------- */

app.put("/api/user/profile", auth, (req, res) => {
  const user = userById(req.user.id);
  if (!user) return res.status(404).json({ error: "User not found." });

  const { name, identifier } = req.body || {};

  const cleanName = String(name || "").trim().slice(0, 60);
  if (!cleanName) {
    return res.status(400).json({ error: "Name cannot be empty." });
  }

  const id = normalizeIdentifier(identifier);
  if (!id.ok) {
    return res.status(400).json({ error: id.error });
  }

  if (id.value !== user.identifier) {
    const conflict = db.users.some(u => u.id !== user.id && u.identifier === id.value);
    if (conflict) {
      return res.status(409).json({ error: "An account with that email or mobile number already exists." });
    }
    user.identifier = id.value;
    user.identifierType = id.type;
  }

  user.name = cleanName;
  saveDb();

  res.json({
    user: publicUser(user),
    message: "Profile updated successfully."
  });
});

app.put("/api/user/password", auth, (req, res) => {
  const user = userById(req.user.id);
  if (!user) return res.status(404).json({ error: "User not found." });

  const { currentPassword, newPassword } = req.body || {};

  if (!currentPassword) {
    return res.status(400).json({ error: "Current password is required." });
  }

  if (!verifyPassword(currentPassword, user.passwordHash)) {
    return res.status(400).json({ error: "Current password is incorrect." });
  }

  if (typeof newPassword !== "string" || newPassword.length < 6) {
    return res.status(400).json({ error: "New password must be at least 6 characters." });
  }

  if (newPassword.length > 200) {
    return res.status(400).json({ error: "New password is too long." });
  }

  user.passwordHash = hashPassword(newPassword);
  saveDb();

  res.json({ ok: true, message: "Password updated successfully." });
});

app.get("/api/user/preferences", auth, (req, res) => {
  const user = userById(req.user.id);
  res.json({ preferences: user?.preferences || null });
});

app.put("/api/user/preferences", auth, (req, res) => {
  const user = userById(req.user.id);
  if (!user) return res.status(404).json({ error: "User not found." });

  const {
    likesBikeRides,
    favoriteFoods,
    likesOutdoorEating,
    sadActivities,
    happyActivities,
    specialInterests
  } = req.body || {};

  user.preferences = {
    likesBikeRides: Boolean(likesBikeRides),
    favoriteFoods: String(favoriteFoods || "").trim().slice(0, 200),
    likesOutdoorEating: Boolean(likesOutdoorEating),
    sadActivities: String(sadActivities || "").trim().slice(0, 300),
    happyActivities: String(happyActivities || "").trim().slice(0, 300),
    specialInterests: String(specialInterests || "").trim().slice(0, 300),
    updatedAt: Date.now()
  };

  saveDb();
  res.json({ preferences: user.preferences, user: publicUser(user) });
});

/* ------------------------- mood & suggestions routes ------------------------- */

app.get("/api/mood/history", auth, (req, res) => {
  const logs = (db.moodLogs || [])
    .filter(m => m.userId === req.user.id)
    .sort((a, b) => b.createdAt - a.createdAt);
  res.json({ moodLogs: logs });
});

app.post("/api/mood", auth, (req, res) => {
  const { mood, note } = req.body || {};
  const validMoods = ["sad", "dull", "stressed", "happy", "calm", "energetic"];
  if (!validMoods.includes(mood)) {
    return res.status(400).json({ error: "Please select a valid mood." });
  }

  const moodLog = {
    id: makeId("m_"),
    userId: req.user.id,
    mood,
    note: String(note || "").trim().slice(0, 300),
    createdAt: Date.now()
  };

  if (!Array.isArray(db.moodLogs)) db.moodLogs = [];
  db.moodLogs.push(moodLog);
  saveDb();

  const user = userById(req.user.id);
  const prefs = user?.preferences || {};

  // Build tailored recommendations based on user preferences
  const suggestions = [];

  if (["sad", "dull", "stressed"].includes(mood)) {
    if (prefs.likesBikeRides) {
      suggestions.push({
        id: "bike_ride",
        title: "Go for a refreshing bike ride or drive",
        description: "A change of scenery and the open breeze can clear your head and shift your energy.",
        icon: "🏍️",
        actionableTask: "Take a 30-min bike ride or drive"
      });
    }

    if (prefs.likesOutdoorEating || prefs.favoriteFoods) {
      const foodText = prefs.favoriteFoods ? `enjoy ${prefs.favoriteFoods}` : "have a nice meal outside";
      suggestions.push({
        id: "food_outside",
        title: `Treat yourself: ${foodText}`,
        description: "Good food brings real comfort. Step outside to your favorite spot and enjoy a great meal.",
        icon: "🍔",
        actionableTask: prefs.favoriteFoods ? `Have some ${prefs.favoriteFoods} outside` : "Have a good meal outside"
      });
    }

    if (prefs.sadActivities) {
      suggestions.push({
        id: "comfort_activity",
        title: `Your comfort space: ${prefs.sadActivities}`,
        description: "You noted this brings you comfort when you feel low. Give yourself permission to unwind.",
        icon: "🎧",
        actionableTask: `Spend time on: ${prefs.sadActivities}`
      });
    }

    if (prefs.specialInterests) {
      suggestions.push({
        id: "special_interest",
        title: `Engage with your interest: ${prefs.specialInterests}`,
        description: "Diving into something you naturally love helps gently reboot your mindset.",
        icon: "🎨",
        actionableTask: `Spend 20 mins on ${prefs.specialInterests}`
      });
    }

    // Default self-care fallbacks if preferences are sparse
    if (suggestions.length < 2) {
      suggestions.push({
        id: "walk_breathe",
        title: "Take a 15-minute nature walk & hydrate",
        description: "Gentle physical movement and fresh air stimulate dopamine and relieve tension.",
        icon: "🌿",
        actionableTask: "Take a 15-min walk outside"
      });
      suggestions.push({
        id: "music_break",
        title: "Listen to a mood-boosting playlist",
        description: "Put on your favorite songs or a comforting podcast with zero pressure.",
        icon: "🎵",
        actionableTask: "Listen to 3 favorite songs"
      });
    }
  } else if (["happy", "energetic"].includes(mood)) {
    if (prefs.happyActivities) {
      suggestions.push({
        id: "happy_activity",
        title: `Keep the momentum: ${prefs.happyActivities}`,
        description: "You're in a great space! Lean into what makes you thrive.",
        icon: "✨",
        actionableTask: prefs.happyActivities
      });
    }
    if (prefs.likesOutdoorEating && prefs.favoriteFoods) {
      suggestions.push({
        id: "celebration_food",
        title: `Celebrate with some ${prefs.favoriteFoods}`,
        description: "Great moods deserve great treats! Savor something delicious today.",
        icon: "🍕",
        actionableTask: `Celebrate with ${prefs.favoriteFoods}`
      });
    }
    suggestions.push({
      id: "capture_gratitude",
      title: "Write a diary note about this moment",
      description: "Jot down why you feel joyful so your future self can look back on this peak moment.",
      icon: "📖",
      isDiaryAction: true
    });
  } else if (mood === "calm") {
    suggestions.push({
      id: "calm_journal",
      title: "Jot down a mindful reflection in your diary",
      description: "Quiet days are perfect for gratitude and thoughtful journaling.",
      icon: "🧘",
      isDiaryAction: true
    });
    if (prefs.likesBikeRides) {
      suggestions.push({
        id: "peaceful_ride",
        title: "Enjoy a scenic, peaceful ride",
        description: "No hurry, just smooth cruising to soak in the calm atmosphere.",
        icon: "🚲",
        actionableTask: "Go for a calm scenic ride"
      });
    }
  }

  res.json({
    moodLog,
    suggestions,
    promptDiary: ["happy", "energetic"].includes(mood),
    message: ["happy", "energetic"].includes(mood)
      ? "You're full of joy and positive energy! Would you like to capture this moment in a diary note?"
      : ["sad", "dull", "stressed"].includes(mood)
      ? "It's completely okay to feel this way. Here are some personalized ideas to comfort and refresh you:"
      : "Peace of mind is priceless. Here are a few mindful ideas for your day:"
  });
});

/* ------------------------- diary routes ------------------------- */

app.get("/api/diary", auth, (req, res) => {
  const entries = (db.diaryEntries || [])
    .filter(d => d.userId === req.user.id)
    .sort((a, b) => b.createdAt - a.createdAt);
  res.json({ diaryEntries: entries });
});

app.post("/api/diary", auth, (req, res) => {
  const text = String(req.body?.text || "").trim();
  if (!text) return res.status(400).json({ error: "Diary entry cannot be empty." });
  if (text.length > 5000) return res.status(400).json({ error: "Diary entry is too long (max 5000 characters)." });

  const title = String(req.body?.title || "").trim().slice(0, 100) || "Memorable Moment";
  const mood = String(req.body?.mood || "").trim().slice(0, 30) || null;

  const entry = {
    id: makeId("d_"),
    userId: req.user.id,
    title,
    text,
    mood,
    createdAt: Date.now(),
    updatedAt: null
  };

  if (!Array.isArray(db.diaryEntries)) db.diaryEntries = [];
  db.diaryEntries.push(entry);
  saveDb();

  res.status(201).json({ diaryEntry: entry });
});

app.patch("/api/diary/:id", auth, (req, res) => {
  const entry = (db.diaryEntries || []).find(d => d.id === req.params.id && d.userId === req.user.id);
  if (!entry) return res.status(404).json({ error: "Diary entry not found." });

  if (req.body?.title !== undefined) {
    entry.title = String(req.body.title || "").trim().slice(0, 100) || "Untitled Entry";
  }
  if (req.body?.text !== undefined) {
    const text = String(req.body.text || "").trim();
    if (!text) return res.status(400).json({ error: "Diary text cannot be empty." });
    if (text.length > 5000) return res.status(400).json({ error: "Diary entry is too long (max 5000 characters)." });
    entry.text = text;
  }
  if (req.body?.mood !== undefined) {
    entry.mood = String(req.body.mood || "").trim().slice(0, 30) || null;
  }

  entry.updatedAt = Date.now();
  saveDb();
  res.json({ diaryEntry: entry });
});

app.delete("/api/diary/:id", auth, (req, res) => {
  const before = (db.diaryEntries || []).length;
  db.diaryEntries = (db.diaryEntries || []).filter(d => !(d.id === req.params.id && d.userId === req.user.id));
  if (db.diaryEntries.length === before) return res.status(404).json({ error: "Diary entry not found." });

  saveDb();
  res.json({ ok: true });
});

/* ------------------------------ personal task routes ------------------------------ */

app.get("/api/tasks", auth, (req, res) => {
  const tasks = db.tasks
    .filter(t => t.userId === req.user.id && !t.team)
    .map(t => publicTask(t, req.user.id));
  res.json({ tasks });
});

app.get("/api/categories", auth, (req, res) => {
  const user = userById(req.user.id);
  if (!Array.isArray(user.categories)) user.categories = [...DEFAULT_CATEGORIES];
  else {
    const known = new Set(user.categories.map(category => category.toLowerCase()));
    user.categories = [...user.categories, ...DEFAULT_CATEGORIES.filter(category => !known.has(category.toLowerCase()))];
  }
  saveDb();
  res.json({ categories: user.categories });
});

app.post("/api/categories", auth, (req, res) => {
  const category = String(req.body?.category || "").trim().replace(/\s+/g, " ");
  if (!category) return res.status(400).json({ error: "Category name is required." });
  if (category.length > 40) return res.status(400).json({ error: "Category name must be 40 characters or fewer." });
  const user = userById(req.user.id);
  if (!Array.isArray(user.categories)) user.categories = [];
  const existing = user.categories.find(item => item.toLowerCase() === category.toLowerCase());
  if (!existing) user.categories.push(category);
  saveDb();
  res.status(201).json({ categories: user.categories, category: existing || category });
});

app.get("/api/model/info", auth, (_req, res) => {
  res.json(modelInfo());
});

app.get("/api/model/shift-info", auth, (_req, res) => {
  res.json(shiftModelInfo());
});

app.post("/api/tasks/shift-prediction", auth, (req, res) => {
  const text = String(req.body?.text || "").trim();
  const deadline = validDeadline(req.body?.deadline);
  if (!text || text.length > 300) return res.status(400).json({ error: "Enter a task name." });
  if (!deadline.ok || !deadline.value || deadline.value <= Date.now()) {
    return res.status(400).json({ error: "Choose a future deadline to predict a date shift." });
  }
  res.json(predictShift({ text, deadline: deadline.value, repeatDays: req.body?.repeatDays }));
});

app.post("/api/tasks/deadline-check", auth, (req, res) => {
  const text = String(req.body?.text || "").trim();
  const dl = validDeadline(req.body?.deadline);
  if (!text || !dl.ok || !dl.value) return res.json({ warning: false });

  const active = db.tasks.filter(task => !task.completed && canAccessTask(task, req.user.id));
  res.json(deadlineAdvice(personalHistory(req.user.id), active, text, dl.value));
});

app.post("/api/tasks", auth, (req, res) => {
  const text = String(req.body?.text || "").trim();
  if (!text) return res.status(400).json({ error: "Task text is required." });
  if (text.length > 300) return res.status(400).json({ error: "Task is too long (max 300 characters)." });

  const dl = validDeadline(req.body?.deadline);
  if (!dl.ok) return res.status(400).json({ error: dl.error });

  // datetime-local is minute-precise — compare at the same resolution
  const confirmed = Boolean(req.body?.confirmed || req.body?.skipCheck);
  const minDeadline = latestMissedDeadline(personalHistory(req.user.id), text, Date.now());
  if (!confirmed && dl.value && minDeadline && deadlineKey(dl.value) < deadlineKey(minDeadline)) {
    return res.status(400).json({
      error: `For “${text}”, use the original deadline (${new Date(minDeadline).toLocaleString()}) or a later date.`
    });
  }

  const team = req.body?.team === true;
  const category = String(req.body?.category || "").trim().replace(/\\s+/g, " ");
  if (category.length > 40) return res.status(400).json({ error: "Category name must be 40 characters or fewer." });
  const owner = userById(req.user.id);
  const repeatDays = Array.isArray(req.body?.repeatDays) ? [...new Set(req.body.repeatDays.map(Number).filter(day => Number.isInteger(day) && day >= 0 && day <= 6))].sort() : [];
  const reminderTime = String(req.body?.reminderTime || "");
  if (reminderTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)) return res.status(400).json({ error: "Invalid reminder time." });
  if (repeatDays.length && !reminderTime) return res.status(400).json({ error: "Choose a time for the weekly reminder." });
  if (category && !(owner.categories || []).some(item => item.toLowerCase() === category.toLowerCase())) {
    return res.status(400).json({ error: "Choose one of your saved categories first." });
  }
  let invitee = null;

  if (team && req.body?.invite) {
    const found = resolveInvitee(req.body.invite, req.user.id);
    if (!found.ok) return res.status(found.status).json({ error: found.error });
    invitee = found.user;
  }

  const task = {
    id: makeId("t_"),
    userId: req.user.id,
    text,
    category,
    repeatDays,
    reminderTime,
    createdAt: Date.now(),
    deadline: dl.value,
    completed: false,
    completedAt: null,
    team,
    progress: [],
    notes: []
  };

  db.tasks.push(task);
  db.taskHistory.push(buildHistoryEntry(task));
  if (invitee) addInvite(task, invitee, req.user.id);
  saveDb();

  res.status(201).json({
    task: publicTask(task, req.user.id),
    invited: invitee ? invitee.name : null
  });
});

app.post("/api/tasks/clear-archived", auth, (req, res) => {
  const removed = new Set(
    db.tasks.filter(t => t.userId === req.user.id && t.completed).map(t => t.id)
  );
  db.tasks = db.tasks.filter(t => !removed.has(t.id));
  db.invites = db.invites.filter(i => !removed.has(i.taskId));
  saveDb();
  res.json({ ok: true, removed: removed.size });
});

app.post("/api/tasks/:id/progress", auth, (req, res) => {
  const task = findAccessibleTask(req);
  if (!task) return res.status(404).json({ error: "Task not found." });
  if (task.completed) {
    return res.status(400).json({ error: "This task is archived — progress can't be updated." });
  }

  const percent = Math.round(Number(req.body?.percent));
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    return res.status(400).json({ error: "Progress must be between 0 and 100." });
  }
  if (percent === 0) {
    return res.status(400).json({ error: "Progress is 0% — nothing was recorded." });
  }

  if (!Array.isArray(task.progress)) task.progress = [];
  const last = task.progress.length ? task.progress[task.progress.length - 1] : null;
  if (last && percent < last.percent) {
    return res.status(409).json({
      error: `Progress can't go backwards — your last entry is ${last.percent}%.`
    });
  }
  if (last && last.percent === percent) {
    return res.status(409).json({ error: "No progress updated — that's the same percentage as your last entry." });
  }

  const noteRaw = req.body?.note;
  let noteText = null;
  if (typeof noteRaw === "string" && noteRaw.trim()) {
    const valid = validNoteText(noteRaw);
    if (!valid.ok) return res.status(400).json({ error: valid.error });
    noteText = valid.value;
  }

  const progressEntry = { percent, at: Date.now(), by: req.user.name };
  if (noteText) progressEntry.note = noteText;
  task.progress.push(progressEntry);

  if (noteText) {
    if (!Array.isArray(task.notes)) task.notes = [];
    task.notes.push({
      id: makeId("n_"),
      text: noteText,
      createdAt: Date.now(),
      updatedAt: null,
      by: req.user.name,
      progressPercent: percent
    });
  }

  if (task.team) {
    recordTeamActivity(
      task,
      req.user,
      "progress",
      `${req.user.name} updated progress to ${percent}%${noteText ? `: “${noteText}”` : ""}`
    );
  }

  saveDb();
  res.status(201).json({ task: publicTask(task, req.user.id) });
});

/* ------------------------------ note routes ------------------------------ */

// Owner or accepted member can add notes.
app.post("/api/tasks/:id/notes", auth, (req, res) => {
  const task = findAccessibleTask(req);
  if (!task) return res.status(404).json({ error: "Task not found." });
  if (task.completed) {
    return res.status(400).json({ error: "This task is archived — notes can't be changed." });
  }

  const note = validNoteText(req.body?.text);
  if (!note.ok) return res.status(400).json({ error: note.error });

  if (!Array.isArray(task.notes)) task.notes = [];
  task.notes.push({
    id: makeId("n_"),
    text: note.value,
    createdAt: Date.now(),
    updatedAt: null,
    by: req.user.name
  });

  if (task.team) {
    recordTeamActivity(
      task,
      req.user,
      "note",
      `${req.user.name} added note: “${note.value}”`
    );
  }

  saveDb();
  res.status(201).json({ task: publicTask(task, req.user.id) });
});

// Only the owner can edit or delete notes (part of editing the task).
function findOwnedTaskForNotes(req, res) {
  const task = db.tasks.find(t => t.id === req.params.id);
  if (!task || !canAccessTask(task, req.user.id)) {
    res.status(404).json({ error: "Task not found." });
    return null;
  }
  if (task.userId !== req.user.id) {
    res.status(403).json({ error: "Only the owner can edit notes on a shared task." });
    return null;
  }
  return task;
}

app.patch("/api/tasks/:id/notes/:noteId", auth, (req, res) => {
  const task = findOwnedTaskForNotes(req, res);
  if (!task) return;
  if (task.completed) {
    return res.status(400).json({ error: "This task is archived — notes can't be changed." });
  }

  const note = (Array.isArray(task.notes) ? task.notes : []).find(n => n.id === req.params.noteId);
  if (!note) return res.status(404).json({ error: "Note not found." });

  const text = validNoteText(req.body?.text);
  if (!text.ok) return res.status(400).json({ error: text.error });
  if (text.value === note.text) {
    return res.status(409).json({ error: "No change — the note already says that." });
  }

  note.text = text.value;
  note.updatedAt = Date.now();
  note.updatedBy = req.user.name;
  if (note.progressPercent != null) {
    const progressEntry = (task.progress || []).find(p => p.percent === note.progressPercent);
    if (progressEntry) progressEntry.note = text.value;
  }

  if (task.team) {
    recordTeamActivity(
      task,
      req.user,
      "note_edit",
      `${req.user.name} edited note: “${text.value}”`
    );
  }

  saveDb();
  res.json({ task: publicTask(task, req.user.id) });
});

app.delete("/api/tasks/:id/notes/:noteId", auth, (req, res) => {
  const task = findOwnedTaskForNotes(req, res);
  if (!task) return;
  if (task.completed) {
    return res.status(400).json({ error: "This task is archived — notes can't be changed." });
  }

  const note = (Array.isArray(task.notes) ? task.notes : []).find(n => n.id === req.params.noteId);
  const before = Array.isArray(task.notes) ? task.notes.length : 0;
  task.notes = (Array.isArray(task.notes) ? task.notes : []).filter(n => n.id !== req.params.noteId);
  if (task.notes.length === before) return res.status(404).json({ error: "Note not found." });
  if (note?.progressPercent != null) {
    const progressEntry = (task.progress || []).find(p => p.percent === note.progressPercent);
    if (progressEntry) delete progressEntry.note;
  }

  if (task.team) {
    recordTeamActivity(
      task,
      req.user,
      "note_delete",
      `${req.user.name} deleted a note`
    );
  }

  saveDb();
  res.json({ task: publicTask(task, req.user.id) });
});

/* ------------------------------ update / delete task ------------------------------ */

app.patch("/api/tasks/:id", auth, (req, res) => {
  const task = findAccessibleTask(req);
  if (!task) return res.status(404).json({ error: "Task not found." });

  const isOwner = task.userId === req.user.id;

  if (!isOwner && (req.body?.text !== undefined || req.body?.deadline !== undefined || req.body?.completed === false)) {
    return res.status(403).json({ error: "Only the owner can edit this shared task." });
  }

  const dl = validDeadline(req.body?.deadline);
  if (!dl.ok) return res.status(400).json({ error: dl.error });
  const previous = db.taskHistory.find(entry => entry.taskId === task.id);

  if (req.body?.text !== undefined) {
    const text = String(req.body.text || "").trim();
    if (!text) return res.status(400).json({ error: "Task text cannot be empty." });
    if (text.length > 300) return res.status(400).json({ error: "Task is too long (max 300 characters)." });
    task.text = text;
  }
  if (previous && (textKey(task.text) !== previous.textKey ||
      (req.body?.deadline !== undefined && dl.value !== task.deadline) ||
      (req.body?.completed === false && task.completed))) {
    rememberMissedPlan(previous, Date.now());
  }

  if (req.body?.deadline !== undefined) {
    task.deadline = dl.value;
  }

  if (req.body?.completed === true && !task.completed) {
    task.completed = true;
    task.completedAt = Date.now();
    if (task.team) {
      recordTeamActivity(task, req.user, "complete", `🎉 ${req.user.name} marked task as completed!`);
    }
  } else if (req.body?.completed === false && task.completed && isOwner) {
    task.completed = false;
    task.completedAt = null;
    if (task.team) {
      recordTeamActivity(task, req.user, "revert", `🔄 ${req.user.name} reopened the task`);
    }
  } else if (task.team && (req.body?.text !== undefined || req.body?.deadline !== undefined)) {
    recordTeamActivity(task, req.user, "edit", `${req.user.name} updated task details`);
  }

  syncHistory(task);
  saveDb();
  res.json({ task: publicTask(task, req.user.id) });
});

app.post("/api/tasks/:id/revert", auth, (req, res) => {
  const original = db.tasks.find(t => t.id === req.params.id);
  if (!original || !canAccessTask(original, req.user.id)) {
    return res.status(404).json({ error: "Task not found." });
  }

  const text = req.body?.text !== undefined ? String(req.body.text).trim() : original.text;
  if (!text) return res.status(400).json({ error: "Task text cannot be empty." });
  if (text.length > 300) return res.status(400).json({ error: "Task is too long (max 300 characters)." });

  const dl = validDeadline(req.body?.deadline);
  if (!dl.ok) return res.status(400).json({ error: dl.error });

  const confirmed = Boolean(req.body?.confirmed || req.body?.skipCheck);
  const minDeadline = latestMissedDeadline(personalHistory(req.user.id), text, Date.now());
  if (!confirmed && dl.value && minDeadline && deadlineKey(dl.value) < deadlineKey(minDeadline)) {
    return res.status(400).json({
      error: `For “${text}”, use the original deadline (${new Date(minDeadline).toLocaleString()}) or a later date.`
    });
  }

  const category = req.body?.category !== undefined ? String(req.body.category).trim() : (original.category || "");
  const repeatDays = Array.isArray(req.body?.repeatDays)
    ? [...new Set(req.body.repeatDays.map(Number).filter(day => Number.isInteger(day) && day >= 0 && day <= 6))].sort()
    : Array.isArray(original.repeatDays)
    ? [...original.repeatDays]
    : [];
  const reminderTime = req.body?.reminderTime !== undefined ? String(req.body.reminderTime || "") : (original.reminderTime || "");

  // Create brand-new active task while keeping original archived task intact for the record
  const newTask = {
    id: makeId("t_"),
    userId: req.user.id,
    text,
    category,
    repeatDays,
    reminderTime,
    createdAt: Date.now(),
    deadline: dl.value,
    completed: false,
    completedAt: null,
    team: Boolean(original.team),
    progress: [],
    notes: [],
    revertedFrom: original.id
  };

  db.tasks.push(newTask);
  db.taskHistory.push(buildHistoryEntry(newTask));
  saveDb();

  res.status(201).json({
    task: publicTask(newTask, req.user.id),
    originalTask: publicTask(original, req.user.id)
  });
});

app.delete("/api/tasks/:id", auth, (req, res) => {
  const task = db.tasks.find(t => t.id === req.params.id);
  if (!task || !canAccessTask(task, req.user.id)) {
    return res.status(404).json({ error: "Task not found." });
  }
  if (task.userId !== req.user.id) {
    return res.status(403).json({ error: "Only the owner can delete this shared task." });
  }

  const history = db.taskHistory.find(h => h.taskId === task.id);
  if (history) {
    history.deletedAt = Date.now();
    if (task.deadline && !task.completed && task.deadline <= Date.now()) {
      history.outcome = "missed";
      history.completedAt = null;
    } else if (!history.completedAt) {
      history.outcome = "deleted";
    }
  }

  removeTaskCascade(task.id);
  saveDb();
  res.json({ ok: true });
});

/* ------------------------------ team routes ------------------------------ */

app.get("/api/team/tasks", auth, (req, res) => {
  const tasks = db.tasks
    .filter(t => t.team && canAccessTask(t, req.user.id))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(t => publicTask(t, req.user.id));
  res.json({ tasks });
});

app.get("/api/team/invites", auth, (req, res) => {
  const invites = db.invites
    .filter(i => i.toUserId === req.user.id && i.status === "pending")
    .map(i => {
      const task = db.tasks.find(t => t.id === i.taskId);
      if (!task) return null;
      const from = userById(i.fromUserId);
      return {
        id: i.id,
        taskId: i.taskId,
        taskText: task.text,
        from: {
          name: from?.name || "Someone",
          identifier: from?.identifier || ""
        },
        createdAt: i.createdAt
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.createdAt - a.createdAt);

  res.json({ invites });
});

app.post("/api/tasks/:id/invites", auth, (req, res) => {
  const task = db.tasks.find(t => t.id === req.params.id);
  if (!task || !canAccessTask(task, req.user.id)) {
    return res.status(404).json({ error: "Task not found." });
  }
  if (task.userId !== req.user.id) {
    return res.status(403).json({ error: "Only the owner can invite people to this task." });
  }
  if (!task.team) {
    return res.status(400).json({ error: "This is a personal task — create it as a shared task to invite people." });
  }

  const found = resolveInvitee(req.body?.identifier, req.user.id);
  if (!found.ok) return res.status(found.status).json({ error: found.error });

  const existing = db.invites.find(
    i => i.taskId === task.id && i.toUserId === found.user.id && i.status !== "declined"
  );
  if (existing) {
    return res.status(409).json({
      error:
        existing.status === "accepted"
          ? `${found.user.name} is already a member.`
          : `${found.user.name} already has a pending invite.`
    });
  }

  addInvite(task, found.user, req.user.id);
  saveDb();
  res.status(201).json({ task: publicTask(task, req.user.id), invited: found.user.name });
});

app.post("/api/team/invites/:id/accept", auth, (req, res) => {
  const invite = db.invites.find(i => i.id === req.params.id && i.toUserId === req.user.id);
  if (!invite) return res.status(404).json({ error: "Invite not found." });
  if (invite.status !== "pending") {
    return res.status(409).json({ error: "This invite was already answered." });
  }

  const task = db.tasks.find(t => t.id === invite.taskId);
  if (!task) {
    db.invites = db.invites.filter(i => i.id !== invite.id);
    saveDb();
    return res.status(404).json({ error: "That task no longer exists." });
  }

  invite.status = "accepted";
  invite.respondedAt = Date.now();
  if (task.team) {
    recordTeamActivity(task, req.user, "member_join", `👋 ${req.user.name} joined the task!`);
  }
  saveDb();
  res.json({ task: publicTask(task, req.user.id) });
});

app.get("/api/team/activities", auth, (req, res) => {
  const since = Number(req.query.since) || 0;
  const list = (Array.isArray(db.teamActivities) ? db.teamActivities : [])
    .filter(a => {
      if (!Array.isArray(a.recipients)) return false;
      return a.recipients.includes(req.user.id) && a.createdAt > since;
    })
    .sort((a, b) => a.createdAt - b.createdAt);

  res.json({ activities: list });
});

app.post("/api/team/invites/:id/decline", auth, (req, res) => {
  const invite = db.invites.find(i => i.id === req.params.id && i.toUserId === req.user.id);
  if (!invite) return res.status(404).json({ error: "Invite not found." });
  if (invite.status !== "pending") {
    return res.status(409).json({ error: "This invite was already answered." });
  }

  invite.status = "declined";
  invite.respondedAt = Date.now();
  saveDb();
  res.json({ ok: true });
});

/* ------------------------------ static frontend ------------------------------ */

app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

const dist = path.join(ROOT, "dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api\/).*/, (req, res) => res.sendFile(path.join(dist, "index.html")));
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server." });
});

export { app };

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  app.listen(PORT, () => {
    console.log(`✅ API server running on http://localhost:${PORT}`);
  });
}

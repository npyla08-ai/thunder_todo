import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../AuthContext.jsx";
import { api } from "../api.js";
import { formatDate, formatStopwatch } from "../format.js";
import TaskForm from "../components/TaskForm.jsx";
import SharedTaskForm from "../components/SharedTaskForm.jsx";
import TaskCard from "../components/TaskCard.jsx";
import ArchivedCard from "../components/ArchivedCard.jsx";
import EmptyState from "../components/EmptyState.jsx";
import DeadlineWarningModal from "../components/DeadlineWarningModal.jsx";
import InterestsModal from "../components/InterestsModal.jsx";
import MoodModal from "../components/MoodModal.jsx";
import MoodDiaryView from "../components/MoodDiaryView.jsx";
import RevertTaskModal from "../components/RevertTaskModal.jsx";
import TeamActivityPopup from "../components/TeamActivityPopup.jsx";
import TaskSearchBar from "../components/TaskSearchBar.jsx";
import SettingsModal from "../components/SettingsModal.jsx";
import { AlertIcon, BellIcon, BellOffIcon } from "../components/Icons.jsx";
import Logo from "../components/Logo.jsx";

const VIEWS = [
  { key: "main", label: "🗒️ My Tasks" },
  { key: "attention", label: "⚠️ Attention Needed" },
  { key: "team", label: "👥 Team / Shared" },
  { key: "archive", label: "🗄️ Archive" },
  { key: "diary", label: "📖 Mood & Diary" }
];

const VIEW_DESCRIPTIONS = {
  main: "Keep today's missions moving.",
  attention: "Handle the deadlines that need you now.",
  team: "Coordinate missions with your crew.",
  archive: "Look back at completed missions.",
  diary: "Check in and capture your thoughts."
};

const MONTH_NAMES_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];

function matchesTaskQuery(task, query) {
  if (!query) return true;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (task.text && task.text.toLowerCase().includes(q)) return true;
  if (task.category && task.category.toLowerCase().includes(q)) return true;
  if (Array.isArray(task.notes) && task.notes.some(n => n.text && n.text.toLowerCase().includes(q))) return true;
  return false;
}

function matchesTaskCategory(task, category) {
  if (!category) return true;
  return task.category === category;
}

function matchesTaskDate(task, dateStr) {
  if (!dateStr) return true;
  if (task.deadline) {
    const d = new Date(task.deadline);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    if (`${yyyy}-${mm}-${dd}` === dateStr) return true;
  }
  if (task.createdAt) {
    const d = new Date(task.createdAt);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    if (`${yyyy}-${mm}-${dd}` === dateStr) return true;
  }
  return false;
}

export default function TasksPage() {
  const { user, logout, updateUser } = useAuth();
  const [currentUser, setCurrentUser] = useState(user);

  useEffect(() => {
    document.body.classList.add("tasks-home");
    return () => document.body.classList.remove("tasks-home");
  }, []);

  useEffect(() => {
    if (user) setCurrentUser(user);
  }, [user]);

  const activeUser = currentUser || user;
  const userDisplayName =
    (activeUser?.name || "").trim() ||
    (activeUser?.identifier
      ? (activeUser.identifier.includes("@") ? activeUser.identifier.split("@")[0] : activeUser.identifier)
      : "User");

  const [preferences, setPreferences] = useState(() => user?.preferences || null);
  const [diaryEntries, setDiaryEntries] = useState([]);
  const [moodLogs, setMoodLogs] = useState([]);
  const [showInterestsModal, setShowInterestsModal] = useState(false);
  const [isFirstTimeInterests, setIsFirstTimeInterests] = useState(false);
  const [showMoodModal, setShowMoodModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const [revertTask, setRevertTask] = useState(null);
  const [teamPopups, setTeamPopups] = useState([]);
  const [highlightedTaskId, setHighlightedTaskId] = useState(null);
  const lastActivityCheckRef = useRef(0);
  const onboardingCheckedRef = useRef(false);

  const [tasks, setTasks] = useState([]);
  const [teamTasks, setTeamTasks] = useState([]);
  const [invites, setInvites] = useState([]);
  const [categories, setCategories] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState("main");
  const [editingId, setEditingId] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [deadlineWarning, setDeadlineWarning] = useState(null);
  const [formReset, setFormReset] = useState({ personal: 0, shared: 0 });
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [filterDate, setFilterDate] = useState("");

  const [notifyEnabled, setNotifyEnabled] = useState(() => {
    try {
      return (
        localStorage.getItem("todoapp.notify") === "1" &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = event => {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false);
    };
    const onKeyDown = event => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const notifiedRef = useRef(new Set());
  const bootSeededRef = useRef(false);
  const invitesSeededRef = useRef(false);

  /* ------------------------------ toasts ------------------------------ */

  const pushToast = useCallback((msg, tone = "info") => {
    const id = Math.random().toString(36).slice(2);
    setToasts(prev => [...prev.slice(-2), { id, msg, tone }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4500);
  }, []);

  /* ------------------------------ data ------------------------------ */

  const loadTasks = useCallback(async () => {
    setLoadError("");
    try {
      const [personal, team, pending, categoryData, diaryData, moodData] = await Promise.all([
        api("/tasks"),
        api("/team/tasks"),
        api("/team/invites"),
        api("/categories"),
        api("/diary").catch(() => ({ diaryEntries: [] })),
        api("/mood/history").catch(() => ({ moodLogs: [] }))
      ]);
      setTasks(personal.tasks);
      setTeamTasks(team.tasks);
      setInvites(pending.invites);
      setCategories(categoryData.categories);
      setDiaryEntries(diaryData.diaryEntries || []);
      setMoodLogs(moodData.moodLogs || []);
    } catch (err) {
      if (err.status === 401) {
        logout();
        return;
      }
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  // Poll for new invites so a fresh invitation shows up without a reload.
  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const { invites: pending } = await api("/team/invites");
        setInvites(pending);
      } catch {
        /* ignore transient refresh errors */
      }
    }, 20000);
    return () => clearInterval(id);
  }, []);

  // Helper to fetch latest activities and update team popups & tasks
  const pollTeamUpdates = useCallback(async (isInitial = false) => {
    try {
      const currentUserId = currentUser?.id || user?.id;
      if (!currentUserId) return;

      // On initial load or login, fetch recent activities from past 24 hours (or since last seen)
      let since = lastActivityCheckRef.current;
      if (isInitial || !since) {
        const savedLastSeen = Number(localStorage.getItem(`todoapp.lastActivitySeen.${currentUserId}`));
        const fallbackSince = Date.now() - 24 * 60 * 60 * 1000;
        since = savedLastSeen && savedLastSeen > fallbackSince ? savedLastSeen : fallbackSince;
      }

      const res = await api(`/team/activities?since=${since}`);
      lastActivityCheckRef.current = Date.now();
      localStorage.setItem(`todoapp.lastActivitySeen.${currentUserId}`, String(Date.now()));

      // Periodically refresh shared tasks in real-time so all teammates see updated progress & notes
      api("/team/tasks").then(data => {
        if (data?.tasks) setTeamTasks(data.tasks);
      }).catch(() => {});

      if (res?.activities?.length) {
        // Show floating bottom-right popup for any updates made by teammates
        const teammateActivities = res.activities.filter(a => a.userId !== currentUserId);
        if (teammateActivities.length) {
          setTeamPopups(prev => {
            const existingIds = new Set(prev.map(p => p.id));
            const fresh = teammateActivities.filter(a => !existingIds.has(a.id));
            return [...prev, ...fresh].slice(-4);
          });
        }
      }
    } catch {
      /* ignore transient refresh errors */
    }
  }, [currentUser?.id, user?.id]);

  // Poll for team activities every 3 seconds to deliver real-time bottom-right popups
  useEffect(() => {
    pollTeamUpdates(true);

    const id = setInterval(() => {
      pollTeamUpdates(false);
    }, 3000);

    return () => clearInterval(id);
  }, [pollTeamUpdates]);

  /* ------------------------------ clock ------------------------------ */

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  /* ------------------------------ derived ------------------------------ */

  const active = useMemo(() => tasks.filter(t => !t.completed), [tasks]);
  const teamActive = useMemo(() => teamTasks.filter(t => !t.completed), [teamTasks]);

  const filteredActive = useMemo(() => {
    return active.filter(t => {
      return (
        matchesTaskQuery(t, searchQuery) &&
        matchesTaskCategory(t, selectedCategory) &&
        matchesTaskDate(t, filterDate)
      );
    });
  }, [active, searchQuery, selectedCategory, filterDate]);

  const filteredTeamActive = useMemo(() => {
    return teamActive.filter(t => {
      return (
        matchesTaskQuery(t, searchQuery) &&
        matchesTaskCategory(t, selectedCategory) &&
        matchesTaskDate(t, filterDate)
      );
    });
  }, [teamActive, searchQuery, selectedCategory, filterDate]);

  const allActive = useMemo(() => [...active, ...teamActive], [active, teamActive]);

  const archived = useMemo(
    () =>
      [...tasks, ...teamTasks]
        .filter(t => t.completed)
        .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)),
    [tasks, teamTasks]
  );

  const attention = useMemo(
    () => allActive.filter(t => t.deadline && t.deadline <= now).sort((a, b) => a.deadline - b.deadline),
    [allActive, now]
  );

  const ownArchivedCount = useMemo(
    () => archived.filter(t => !t.team || t.role === "owner").length,
    [archived]
  );

  /* --------------------- invite notifications --------------------- */

  useEffect(() => {
    if (loading || invitesSeededRef.current) return;
    invitesSeededRef.current = true;
    if (invites.length) {
      pushToast(
        `✉️ You have ${invites.length} team invite${invites.length > 1 ? "s" : ""} waiting in “Team / Shared”`,
        "info"
      );
    }
  }, [loading, invites, pushToast]);

  // On first load, don't fire one toast per old task — one summary instead.
  useEffect(() => {
    if (loading || bootSeededRef.current) return;
    bootSeededRef.current = true;

    const overdue = allActive.filter(t => t.deadline && t.deadline <= Date.now());
    overdue.forEach(t => notifiedRef.current.add(`${t.id}:${t.deadline}`));

    if (overdue.length) {
      pushToast(
        `⏰ ${overdue.length} task${overdue.length > 1 ? "s" : ""} already past the deadline — check “Attention Needed”`,
        "error"
      );
    }
  }, [loading, allActive, pushToast]);

  // Notify when a countdown crosses zero (once per task/deadline pair).
  useEffect(() => {
    const fresh = allActive.filter(
      t => t.deadline && t.deadline <= now && !notifiedRef.current.has(`${t.id}:${t.deadline}`)
    );
    if (!fresh.length) return;

    fresh.forEach(t => notifiedRef.current.add(`${t.id}:${t.deadline}`));

    const label = fresh.length === 1 ? `“${fresh[0].text}”` : `${fresh.length} tasks`;
    pushToast(`⏰ ${label} hit the deadline — needs attention!`, "error");

    try {
      if (notifyEnabled && typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification("⏰ Task deadline reached", {
          body: fresh.map(t => t.text).join(" · "),
          tag: "todo-attention"
        });
      }
    } catch {
      /* notifications unavailable — in-app toast already shown */
    }
  }, [now, allActive, notifyEnabled, pushToast]);

  useEffect(() => {
    const date = new Date(now);
    const day = date.getDay();
    const minute = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
    const due = allActive.filter(task => !task.completed && task.reminderTime === minute && task.repeatDays?.includes(day));
    due.forEach(task => {
      const key = `todoapp.reminder.${task.id}.${date.toDateString()}`;
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
      const message = ["Time to crush those weights! 💪", "Your future self says: let's get moving! ⚡", "Small steps, strong habits. Time to go! 🌟"][day % 3];
      pushToast(`${message} ${task.text}`);
      try {
        if (notifyEnabled && typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("Your task reminder", { body: `${message} ${task.text}`, tag: `todo-reminder-${task.id}` });
        }
      } catch { /* in-app reminder remains available */ }
    });
  }, [now, allActive, notifyEnabled, pushToast]);

  /* ------------------------------ helpers ------------------------------ */

  const findTask = useCallback(
    id => tasks.find(t => t.id === id) || teamTasks.find(t => t.id === id),
    [tasks, teamTasks]
  );

  const replaceTask = useCallback(updated => {
    setTasks(prev => prev.map(t => (t.id === updated.id ? updated : t)));
    setTeamTasks(prev => prev.map(t => (t.id === updated.id ? updated : t)));
  }, []);

  const dropTask = useCallback(id => {
    setTasks(prev => prev.filter(t => t.id !== id));
    setTeamTasks(prev => prev.filter(t => t.id !== id));
    setEditingId(prev => (prev === id ? null : prev));
  }, []);

  /* ------------------------------ actions ------------------------------ */

  const createTask = useCallback(
    async ({ text, deadline, invite, team, category, repeatDays, reminderTime, skipCheck }) => {
      if (!skipCheck && deadline) {
        const check = await api("/tasks/deadline-check", {
          method: "POST",
          body: { text, deadline }
        });
        if (check.warning) {
          setDeadlineWarning({ ...check, text, deadline, invite: invite || "", team: !!team, category: category || "", repeatDays, reminderTime });
          return false; // the form stays open until the user decides
        }
      }

      const { task, invited } = await api("/tasks", {
        method: "POST",
        body: {
          text,
          deadline,
          team: !!team,
          category: category || "",
          repeatDays,
          reminderTime,
          invite: team && invite ? invite : undefined,
          confirmed: Boolean(skipCheck)
        }
      });

      if (team) {
        setTeamTasks(prev => [task, ...prev]);
        pushToast(invited ? `👥 Shared task created — invite sent to ${invited}` : "👥 Shared task created");
      } else {
        setTasks(prev => [task, ...prev]);
      }
      return true;
    },
    [pushToast]
  );

  const addTask = useCallback(
    (text, deadline, category, repeat) => createTask({ text, deadline, category, ...repeat, team: false }),
    [createTask]
  );

  const addSharedTask = useCallback(
    (text, deadline, invite, category, repeat) => createTask({ text, deadline, invite, category, ...repeat, team: true }),
    [createTask]
  );

  async function confirmDeadline(chosenDeadline) {
    const warning = deadlineWarning;
    setDeadlineWarning(null);
    if (!warning) return;
    try {
      if (warning.isReverting && warning.revertFromId) {
        const res = await api(`/tasks/${warning.revertFromId}/revert`, {
          method: "POST",
          body: {
            text: warning.text,
            deadline: chosenDeadline,
            confirmed: true
          }
        });
        if (res.task.team) {
          setTeamTasks(prev => [res.task, ...prev]);
        } else {
          setTasks(prev => [res.task, ...prev]);
        }
        setRevertTask(null);
        pushToast(`✓ “${res.task.text}” reverted as new active task! Archive record kept.`);
        return;
      }

      const created = await createTask({
        text: warning.text,
        deadline: chosenDeadline,
        invite: warning.invite,
        category: warning.category,
        repeatDays: warning.repeatDays,
        reminderTime: warning.reminderTime,
        team: warning.team,
        skipCheck: true
      });
      // The form's own submit handler already returned early for the warning,
      // so remount it to clear the values that were held for the decision.
      if (created) {
        setFormReset(prev => ({
          ...prev,
          [warning.team ? "shared" : "personal"]: prev[warning.team ? "shared" : "personal"] + 1
        }));
      }
    } catch (err) {
      pushToast(err.message, "error");
    }
  }

  async function handleRevertTask(id, { text, deadline, confirmed }) {
    if (!confirmed && deadline) {
      const check = await api("/tasks/deadline-check", {
        method: "POST",
        body: { text, deadline }
      });
      if (check.warning) {
        setDeadlineWarning({
          ...check,
          text,
          deadline,
          revertFromId: id,
          isReverting: true
        });
        return;
      }
    }

    const res = await api(`/tasks/${id}/revert`, {
      method: "POST",
      body: { text, deadline, confirmed: true }
    });

    if (res.task.team) {
      setTeamTasks(prev => [res.task, ...prev]);
    } else {
      setTasks(prev => [res.task, ...prev]);
    }

    setRevertTask(null);
    pushToast(`✓ “${res.task.text}” reverted as new active task! Archive copy kept.`);
  }

  async function addCategory(value) {
    const { categories: saved, category } = await api("/categories", { method: "POST", body: { category: value } });
    setCategories(saved);
    return category;
  }

  /* ------------------- onboarding & mood check-in prompt ------------------- */

  useEffect(() => {
    if (loading || onboardingCheckedRef.current) return;
    onboardingCheckedRef.current = true;

    // Check if user has preferences filled out
    const hasPrefs = Boolean(
      currentUser?.preferences?.favoriteFoods ||
      currentUser?.preferences?.sadActivities ||
      currentUser?.preferences?.happyActivities ||
      currentUser?.preferences?.specialInterests
    );

    if (!hasPrefs) {
      setIsFirstTimeInterests(true);
      setShowInterestsModal(true);
    } else {
      // Check if mood check-in has been prompted today
      const todayKey = `todoapp.moodChecked.${currentUser.id}.${new Date().toDateString()}`;
      if (!localStorage.getItem(todayKey)) {
        setShowMoodModal(true);
      }
    }
  }, [loading, currentUser]);

  async function savePreferences(prefs) {
    try {
      const data = await api("/user/preferences", { method: "PUT", body: prefs });
      setPreferences(data.preferences);
      setCurrentUser(prev => ({ ...prev, preferences: data.preferences }));
      setShowInterestsModal(false);
      pushToast("✨ Preferences saved successfully!");
      const userId = currentUser?.id || user?.id;
      if (userId) {
        const todayKey = `todoapp.moodChecked.${userId}.${new Date().toDateString()}`;
        if (!localStorage.getItem(todayKey)) {
          setShowMoodModal(true);
        }
      }
      return data;
    } catch (err) {
      pushToast(err.message, "error");
      throw err;
    }
  }

  async function handleUpdateProfile(newName, newIdentifier) {
    try {
      const data = await api("/user/profile", {
        method: "PUT",
        body: { name: newName, identifier: newIdentifier }
      });
      if (data.user) {
        setCurrentUser(data.user);
        updateUser(data.user);
      }
      return data.user;
    } catch (err) {
      pushToast(err.message, err.status === 409 || err.status === 400 ? "warn" : "error");
      throw err;
    }
  }

  async function handleUpdatePassword(currentPassword, newPassword) {
    try {
      const data = await api("/user/password", {
        method: "PUT",
        body: { currentPassword, newPassword }
      });
      return data.ok;
    } catch (err) {
      pushToast(err.message, err.status === 400 ? "warn" : "error");
      throw err;
    }
  }

  async function saveMood(mood, note) {
    try {
      const data = await api("/mood", { method: "POST", body: { mood, note } });
      setMoodLogs(prev => [data.moodLog, ...prev]);
      const userId = currentUser?.id || user?.id;
      if (userId) {
        const todayKey = `todoapp.moodChecked.${userId}.${new Date().toDateString()}`;
        localStorage.setItem(todayKey, "1");
      }
      pushToast(`Mood recorded: ${mood} 😊`);
      return data;
    } catch (err) {
      pushToast(err.message, "error");
      throw err;
    }
  }

  async function saveDiary({ title, text, mood }) {
    try {
      const { diaryEntry } = await api("/diary", { method: "POST", body: { title, text, mood } });
      setDiaryEntries(prev => [diaryEntry, ...prev]);
      pushToast("📖 Diary entry saved!");
      return diaryEntry;
    } catch (err) {
      pushToast(err.message, "error");
    }
  }

  async function editDiary(id, patch) {
    try {
      const { diaryEntry } = await api(`/diary/${id}`, { method: "PATCH", body: patch });
      setDiaryEntries(prev => prev.map(d => (d.id === id ? diaryEntry : d)));
      pushToast("📝 Diary entry updated!");
    } catch (err) {
      pushToast(err.message, "error");
    }
  }

  async function deleteDiary(id) {
    try {
      await api(`/diary/${id}`, { method: "DELETE" });
      setDiaryEntries(prev => prev.filter(d => d.id !== id));
      pushToast("🗑️ Diary entry deleted");
    } catch (err) {
      pushToast(err.message, "error");
    }
  }

  async function addSelfCareTask(taskText) {
    const ok = await addTask(taskText, null, "Personal", { repeatDays: [], reminderTime: "" });
    if (ok) {
      pushToast("🌸 Self-care task added to your active list!");
    }
  }

  const patchTask = useCallback(
    async (id, patch) => {
      const { task } = await api(`/tasks/${id}`, { method: "PATCH", body: patch });
      replaceTask(task);
      return task;
    },
    [replaceTask]
  );

  const completeTask = useCallback(
    async id => {
      try {
        const target = findTask(id);
        await patchTask(id, { completed: true });
        pushToast("✅ Task completed — moved to archive");

        if (target?.team) {
          const localPopup = {
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            taskId: target.id,
            taskText: target.text,
            userName: currentUser?.name || user?.name || "You",
            type: "completed",
            message: "marked task as completed",
            timestamp: Date.now()
          };
          setTeamPopups(prev => [localPopup, ...prev]);
        }
      } catch (err) {
        pushToast(err.message, "error");
      }
    },
    [patchTask, pushToast, findTask, currentUser?.name, user?.name]
  );

  const removeTask = useCallback(
    async id => {
      await api(`/tasks/${id}`, { method: "DELETE" });
      dropTask(id);
      pushToast("🗑️ Task deleted");
    },
    [dropTask, pushToast]
  );

  async function updateProgress(id, percent, noteText) {
    const value = Math.round(Number(percent));

    if (!Number.isFinite(value) || value <= 0) {
      pushToast("⚠️ No progress updated — 0% isn't recorded. Move the slider above 0 first.", "warn");
      return false;
    }

    const task = findTask(id);
    const history = Array.isArray(task?.progress) ? task.progress : [];
    const last = history.length ? history[history.length - 1] : null;

    if (last && value < last.percent) {
      pushToast(`⚠️ Progress can't go backwards — your last entry is ${last.percent}%.`, "warn");
      return false;
    }

    if (last && last.percent === value) {
      pushToast(`⚠️ No progress updated — that's the same as your last entry (${value}%).`, "warn");
      return false;
    }

    try {
      const { task: updated } = await api(`/tasks/${id}/progress`, {
        method: "POST",
        body: { percent: value, note: noteText ? String(noteText).trim() : undefined }
      });
      replaceTask(updated);
      pushToast(`📈 Progress updated to ${value}%${noteText ? " with new note" : ""}`);

      if (updated.team) {
        const localPopup = {
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          taskId: updated.id,
          taskText: updated.text,
          userName: currentUser?.name || user?.name || "You",
          type: "progress",
          message: noteText ? `updated progress to ${value}%: "${noteText}"` : `updated progress to ${value}%`,
          timestamp: Date.now()
        };
        setTeamPopups(prev => [localPopup, ...prev]);
      }
      return true;
    } catch (err) {
      pushToast(err.message, err.status === 409 || err.status === 400 ? "warn" : "error");
      return false;
    }
  }

  async function saveEdit(task, text, deadlineValue) {
    try {
      await patchTask(task.id, {
        text,
        deadline: deadlineValue ? new Date(deadlineValue).getTime() : null
      });
      setEditingId(null);
    } catch (err) {
      pushToast(err.message, "error");
    }
  }

  async function editNote(id, noteId, text) {
    try {
      const { task } = await api(`/tasks/${id}/notes/${noteId}`, { method: "PATCH", body: { text } });
      replaceTask(task);
      pushToast("📝 Note updated");
      return true;
    } catch (err) {
      pushToast(err.message, err.status === 409 ? "warn" : "error");
      return false;
    }
  }

  async function deleteNote(id, noteId) {
    try {
      const { task } = await api(`/tasks/${id}/notes/${noteId}`, { method: "DELETE" });
      replaceTask(task);
      pushToast("🗑️ Note deleted");
    } catch (err) {
      pushToast(err.message, "error");
    }
  }

  async function inviteMember(id, identifier) {
    try {
      const { task, invited } = await api(`/tasks/${id}/invites`, {
        method: "POST",
        body: { identifier }
      });
      replaceTask(task);
      pushToast(`✉️ Invite sent to ${invited}`);
      return true;
    } catch (err) {
      pushToast(err.message, err.status === 409 ? "warn" : "error");
      return false;
    }
  }

  async function acceptInvite(inviteId) {
    try {
      const { task } = await api(`/team/invites/${inviteId}/accept`, { method: "POST" });
      setInvites(prev => prev.filter(i => i.id !== inviteId));
      setTeamTasks(prev => (prev.some(t => t.id === task.id) ? prev.map(t => (t.id === task.id ? task : t)) : [task, ...prev]));
      pushToast("🤝 Invite accepted — the shared task is now in your list");
    } catch (err) {
      pushToast(err.message, "error");
    }
  }

  async function declineInvite(inviteId) {
    try {
      await api(`/team/invites/${inviteId}/decline`, { method: "POST" });
      setInvites(prev => prev.filter(i => i.id !== inviteId));
      pushToast("Invite declined");
    } catch (err) {
      pushToast(err.message, "error");
    }
  }

  async function clearArchive() {
    try {
      await api("/tasks/clear-archived", { method: "POST" });
      const owned = new Set(
        [...tasks, ...teamTasks]
          .filter(t => t.completed && (!t.team || t.role === "owner"))
          .map(t => t.id)
      );
      setTasks(prev => prev.filter(t => !owned.has(t.id)));
      setTeamTasks(prev => prev.filter(t => !owned.has(t.id)));
      pushToast("🗑️ Archive cleared");
    } catch (err) {
      pushToast(err.message, "error");
    }
  }

  async function toggleNotifications() {
    if (typeof Notification === "undefined") {
      pushToast("This browser doesn't support notifications — in-app alerts still work", "error");
      return;
    }
    if (notifyEnabled) {
      setNotifyEnabled(false);
      try {
        localStorage.removeItem("todoapp.notify");
      } catch {}
      pushToast("🔕 Browser notifications off — in-app alerts stay on");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        setNotifyEnabled(true);
        try {
          localStorage.setItem("todoapp.notify", "1");
        } catch {}
        pushToast("🔔 Browser notifications enabled");
      } else {
        pushToast("Notifications blocked — in-app alerts will still appear", "error");
      }
    } catch {
      pushToast("Couldn't enable notifications — in-app alerts still work", "error");
    }
  }

  function confirmDelete(task) {
    setConfirmState({
      title: task.team ? "Delete shared task?" : "Delete task?",
      body: task.team
        ? `“${task.text}” will be removed for everyone in the team — this can't be undone.`
        : `“${task.text}” will be removed permanently.`,
      action: () => removeTask(task.id).catch(err => pushToast(err.message, "error"))
    });
  }

  const dismissTeamPopup = useCallback(id => {
    setTeamPopups(prev => prev.filter(p => p.id !== id));
  }, []);

  const handleOpenTeamTask = useCallback(
    taskId => {
      const isCompleted = archived.some(t => t.id === taskId);
      setView(isCompleted ? "archive" : "team");
      setHighlightedTaskId(taskId);

      setTimeout(() => {
        setHighlightedTaskId(null);
      }, 4500);

      requestAnimationFrame(() => {
        setTimeout(() => {
          const el = document.getElementById(`task-${taskId}`);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }, 120);
      });
    },
    [archived]
  );

  function renderTaskCard(t) {
    const isOwner = !t.team || t.role === "owner";
    return (
      <TaskCard
        key={t.id}
        task={t}
        now={now}
        editing={editingId === t.id}
        canEdit={isOwner}
        canDelete={isOwner}
        canModifyNotes={isOwner}
        highlighted={highlightedTaskId === t.id}
        onStartEdit={() => setEditingId(t.id)}
        onCancelEdit={() => setEditingId(null)}
        onSaveEdit={(text, deadlineValue) => saveEdit(t, text, deadlineValue)}
        onComplete={() => completeTask(t.id)}
        onUpdateProgress={updateProgress}
        onEditNote={editNote}
        onDeleteNote={deleteNote}
        onInvite={inviteMember}
        onDelete={() => confirmDelete(t)}
      />
    );
  }

  /* ------------------------------ render ------------------------------ */

  if (loading) {
    return (
      <div className="splash">
        <div className="spinner" aria-label="Loading tasks" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="app">
        <div className="load-error">
          <p>⚠️ {loadError}</p>
          <div className="load-error-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setLoading(true);
                loadTasks();
              }}
            >
              Try again
            </button>
            <button type="button" className="btn btn-ghost" onClick={logout}>
              Logout
            </button>
          </div>
        </div>
      </div>
    );
  }

  const todayObj = new Date(now);
  const todayDay = todayObj.getDate();
  const todayMonth = MONTH_NAMES_SHORT[todayObj.getMonth()];
  const todayWeekday = todayObj.toLocaleDateString("en-US", { weekday: "short" });

  return (
    <div className="app">
      <header className={`control-room-header-wrap${menuOpen ? " menu-open" : ""}`}>
        <div className="control-topbar-nav">
          <div className="control-topbar-brand">
            <span className="control-live-indicator" aria-hidden="true">●</span>
            <span className="control-welcome-text">Logged in as <strong>{userDisplayName}</strong></span>
          </div>

          <div className="account-menu" ref={menuRef}>
            <button
              type="button"
              className="account-menu-trigger"
              aria-expanded={menuOpen}
              aria-controls="account-menu-options"
              aria-label="Open account menu"
              onClick={() => setMenuOpen(open => !open)}
            >
              <span className="account-menu-avatar" aria-hidden="true">{userDisplayName.charAt(0).toUpperCase()}</span>
              <span>Menu</span>
              <span className="account-menu-chevron" aria-hidden="true">⌄</span>
            </button>
            {menuOpen && (
              <div className="account-menu-panel" id="account-menu-options" role="group" aria-label="Account options">
                <button type="button" onClick={() => { setMenuOpen(false); setShowMoodModal(true); }}>😊 <span>Mood check-in</span></button>
                <button type="button" onClick={() => { setMenuOpen(false); setIsFirstTimeInterests(false); setShowInterestsModal(true); }}>🌸 <span>Interests</span></button>
                <button type="button" aria-pressed={notifyEnabled} onClick={() => { setMenuOpen(false); toggleNotifications(); }}>
                  {notifyEnabled ? <BellIcon /> : <BellOffIcon />} <span>Notifications {notifyEnabled ? "On" : "Off"}</span>
                </button>
                <button type="button" onClick={() => { setMenuOpen(false); setShowSettingsModal(true); }}>⚙️ <span>Settings</span></button>
                <div className="account-menu-divider" />
                <button type="button" className="account-menu-logout" onClick={() => { setMenuOpen(false); logout(); }}>↪ <span>Logout</span></button>
              </div>
            )}
          </div>
        </div>

        <section className="control-room-banner" aria-label="Control Room Banner">
          <div className="control-banner-content">
            <div className="control-banner-left">
              <div className="control-banner-title-group">
                <Logo size={46} className="control-banner-logo" />
                <div className="control-banner-text">
                  <h1 className="control-room-title">{userDisplayName} Control Room!</h1>
                  <p className="control-room-subtitle">
                    Personal &amp; shared tasks, deadlines, live timers &amp; workspace
                  </p>
                </div>
              </div>
            </div>

            <div className="control-banner-right">
              <div className="control-date-card" aria-label={`Today's date: ${todayDay} ${todayMonth}`}>
                <div className="control-date-calendar">
                  <span className="control-date-calendar-month">{todayMonth}</span>
                  <span className="control-date-calendar-day">{todayDay}</span>
                </div>
                <div className="control-date-meta">
                  <span className="control-date-label">Today</span>
                  <span className="control-date-weekday">{todayWeekday}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </header>

      <div className="workspace-layout">
      <nav className="views" aria-label="Views">
        <div className="views-heading">
          <span className="views-heading-mark" aria-hidden="true">⚡</span>
          <span>Mission navigation</span>
        </div>
        {VIEWS.map(v => {
          const count =
            v.key === "main"
              ? active.length
              : v.key === "attention"
              ? attention.length
              : v.key === "team"
                ? teamActive.length
                : v.key === "archive"
                  ? archived.length
                  : v.key === "diary"
                    ? diaryEntries.length
                    : 0;
          return (
            <button
              key={v.key}
              type="button"
              className={`view-tab${view === v.key ? " active" : ""}`}
              aria-current={view === v.key ? "page" : undefined}
              onClick={() => {
                setView(v.key);
                setEditingId(null);
              }}
            >
              {v.label}
              <span className="tab-count" aria-label={`${count} ${v.label} items`}>{count}</span>
              {v.key === "team" && invites.length > 0 && (
                <span className="tab-badge" aria-label={`${invites.length} pending invites`} title={`${invites.length} pending invites`}>✉ {invites.length}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="workspace-content">
      <div className="workspace-intro">
        <div>
          <span className="workspace-kicker">CONTROL ROOM / {String(VIEWS.find(v => v.key === view)?.label || "My Tasks").replace(/^[^\s]+\s/, "").toUpperCase()}</span>
          <h2>{VIEWS.find(v => v.key === view)?.label}</h2>
          <p>{VIEW_DESCRIPTIONS[view]}</p>
        </div>
      </div>
      {view === "main" && (
        <main>
          {invites.length > 0 && (
            <button type="button" className="invite-banner" onClick={() => setView("team")}>
              <BellIcon />
              <span>
                You have {invites.length} team invite{invites.length > 1 ? "s" : ""} waiting — review and accept to join
                the shared task{invites.length > 1 ? "s" : ""}.
              </span>
              <span className="invite-banner-go">Open Team / Shared →</span>
            </button>
          )}

          <TaskForm key={formReset.personal} onAdd={addTask} pushToast={pushToast} categories={categories} onAddCategory={addCategory} />

          {attention.length > 0 && (
            <section className="attention-panel" aria-label="Attention needed">
              <div className="attention-head">
                <h2>
                  <AlertIcon /> Attention needed
                </h2>
                <span className="pill-count">{attention.length}</span>
              </div>
              <ul className="attention-list">
                {attention.map(t => (
                  <li key={t.id} className="attention-row">
                    <span className="attention-dot" aria-hidden="true">
                      <AlertIcon />
                    </span>
                    <span className="attention-text" title={t.text}>
                      {t.text}
                    </span>
                    <span className="chip chip-danger">Overdue by {formatStopwatch(now - t.deadline)}</span>
                    <button type="button" className="btn btn-small" onClick={() => completeTask(t.id)}>
                      ✓ Done
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="list-section" aria-label="Active tasks">
            <div className="section-head">
              <h2>Active tasks</h2>
              <span className="muted-note">
                {active.length !== filteredActive.length
                  ? `${filteredActive.length} of ${active.length} shown`
                  : `${active.length} total`}
              </span>
            </div>

            <TaskSearchBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedCategory={selectedCategory}
              onCategoryChange={setSelectedCategory}
              categories={categories}
              filterDate={filterDate}
              onDateChange={setFilterDate}
              onReset={() => {
                setSearchQuery("");
                setSelectedCategory("");
                setFilterDate("");
              }}
              totalCount={active.length}
              filteredCount={filteredActive.length}
            />

            <ul className="task-list">{filteredActive.map(renderTaskCard)}</ul>

            {active.length > 0 && filteredActive.length === 0 && (
              <EmptyState icon="🔍" title="No matching active tasks">
                No active tasks match your search or filter criteria.
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-small btn-primary"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("");
                      setFilterDate("");
                    }}
                  >
                    Clear all filters
                  </button>
                </div>
              </EmptyState>
            )}

            {active.length === 0 && (
              <EmptyState icon="🗒️" title="No active tasks">
                Add one above — set an optional deadline and its countdown starts immediately. Looking for shared work?
                Open the <strong>Team / Shared</strong> tab.
              </EmptyState>
            )}
          </section>
        </main>
      )}

      {view === "attention" && (
        <section className="attention-standalone" aria-label="Attention needed">
          <div className="archive-head">
            <h2>
              <AlertIcon /> Attention needed
            </h2>
            <span className="muted-note">{attention.length} needing attention</span>
          </div>

          {attention.length > 0 ? (
            <>
              <p className="attention-empty">
                These tasks are past their deadline. Finish them to clear this list — the countdown keeps running.
              </p>
              <ul className="task-list">{attention.map(renderTaskCard)}</ul>
            </>
          ) : (
            <EmptyState icon="🎉" title="Nothing needs attention">
              Every active task is still inside its deadline. Tasks that pass their deadline show up here, with a live
              overdue timer.
            </EmptyState>
          )}
        </section>
      )}

      {view === "team" && (
        <main>
          <section className="list-section" aria-label="New shared task">
            <div className="section-head">
              <h2>👥 Team / Shared</h2>
              <span className="muted-note">Separate from your personal tasks</span>
            </div>
            <p className="muted-note team-hint">
              Create a shared task and invite a teammate by their account's email or mobile number. Invitees get the
              invite in-app; once they accept they can update progress, add notes and complete it. Only you (the owner)
              can edit or delete it.
            </p>
            <SharedTaskForm key={formReset.shared} onAdd={addSharedTask} pushToast={pushToast} categories={categories} onAddCategory={addCategory} />
          </section>

          {invites.length > 0 && (
            <section className="invites-panel" aria-label="Team invites">
              <div className="attention-head">
                <h2>
                  <BellIcon /> Invites for you
                </h2>
                <span className="pill-count">{invites.length}</span>
              </div>
              <ul className="invite-list">
                {invites.map(inv => (
                  <li key={inv.id} className="invite-row">
                    <span className="attention-dot" aria-hidden="true">
                      <BellIcon />
                    </span>
                    <div className="invite-body">
                      <span className="invite-text">
                        <strong>{inv.from.name}</strong> invited you to “{inv.taskText}”
                      </span>
                      <span className="invite-time">{formatDate(inv.createdAt)}</span>
                    </div>
                    <div className="invite-actions">
                      <button type="button" className="btn btn-small btn-primary" onClick={() => acceptInvite(inv.id)}>
                        Accept
                      </button>
                      <button type="button" className="btn btn-small" onClick={() => declineInvite(inv.id)}>
                        Decline
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="list-section" aria-label="Shared tasks">
            <div className="section-head">
              <h2>Shared tasks</h2>
              <span className="muted-note">
                {filteredTeamActive.length} of {teamActive.length} active
              </span>
            </div>

            <TaskSearchBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedCategory={selectedCategory}
              onCategoryChange={setSelectedCategory}
              categories={categories}
              filterDate={filterDate}
              onDateChange={setFilterDate}
              onReset={() => {
                setSearchQuery("");
                setSelectedCategory("");
                setFilterDate("");
              }}
              totalCount={teamActive.length}
              filteredCount={filteredTeamActive.length}
            />

            <ul className="task-list">{filteredTeamActive.map(renderTaskCard)}</ul>

            {teamActive.length > 0 && filteredTeamActive.length === 0 && (
              <EmptyState icon="🔍" title="No matching shared tasks">
                No shared tasks match your search or filter criteria.
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-small btn-primary"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("");
                      setFilterDate("");
                    }}
                  >
                    Clear all filters
                  </button>
                </div>
              </EmptyState>
            )}

            {teamActive.length === 0 && (
              <EmptyState icon="👥" title="No shared tasks yet">
                Create one above and invite a teammate. Accepted tasks appear here for everyone on the task — and in
                the archive once completed.
              </EmptyState>
            )}
          </section>
        </main>
      )}

      {view === "archive" && (
        <section className="archive-view" aria-label="Archived tasks">
          <div className="archive-head">
            <h2>🗄️ Archived tasks</h2>
            {ownArchivedCount > 0 && (
              <button
                type="button"
                className="btn btn-ghost-danger"
                onClick={() =>
                  setConfirmState({
                    title: "Clear your archived tasks?",
                    body: `This permanently removes ${ownArchivedCount} archived task${ownArchivedCount > 1 ? "s" : ""} you own. Shared tasks owned by teammates stay archived.`,
                    action: clearArchive
                  })
                }
              >
                Clear all
              </button>
            )}
          </div>

          <ul className="task-list">
            {archived.map(t => (
              <ArchivedCard
                key={t.id}
                task={t}
                canDelete={!t.team || t.role === "owner"}
                highlighted={highlightedTaskId === t.id}
                onRevert={() => setRevertTask(t)}
                onDelete={() =>
                  setConfirmState({
                    title: "Delete archived task?",
                    body: `“${t.text}” will be removed permanently.`,
                    action: () => removeTask(t.id).catch(err => pushToast(err.message, "error"))
                  })
                }
              />
            ))}
          </ul>

          {archived.length === 0 && (
            <EmptyState icon="📦" title="Nothing archived yet">
              Mark a task as done and it will appear here with its creation date, completion date, total time taken —
              and whether it was on time.
            </EmptyState>
          )}
        </section>
      )}

      {view === "diary" && (
        <MoodDiaryView
          diaryEntries={diaryEntries}
          moodLogs={moodLogs}
          onAddDiary={saveDiary}
          onEditDiary={editDiary}
          onDeleteDiary={deleteDiary}
          onOpenMoodModal={() => setShowMoodModal(true)}
          onOpenInterests={() => {
            setIsFirstTimeInterests(false);
            setShowInterestsModal(true);
          }}
        />
      )}

      {deadlineWarning && (
        <DeadlineWarningModal
          warning={deadlineWarning}
          onCancel={() => setDeadlineWarning(null)}
          onConfirm={confirmDeadline}
        />
      )}

      {showInterestsModal && (
        <InterestsModal
          initialPreferences={preferences}
          onSave={savePreferences}
          onCancel={() => setShowInterestsModal(false)}
          isFirstTime={isFirstTimeInterests}
        />
      )}

      {showMoodModal && (
        <MoodModal
          user={currentUser}
          onSaveMood={saveMood}
          onSaveDiary={saveDiary}
          onAddTask={addSelfCareTask}
          onClose={() => setShowMoodModal(false)}
          onOpenInterests={() => {
            setIsFirstTimeInterests(false);
            setShowInterestsModal(true);
          }}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          user={currentUser || user}
          onClose={() => setShowSettingsModal(false)}
          onUpdateProfile={handleUpdateProfile}
          onUpdatePassword={handleUpdatePassword}
          pushToast={pushToast}
        />
      )}

      {revertTask && (
        <RevertTaskModal
          task={revertTask}
          onClose={() => setRevertTask(null)}
          onRevert={params => handleRevertTask(revertTask.id, params)}
        />
      )}

      {confirmState && (
        <div className="modal-backdrop" onClick={() => setConfirmState(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={confirmState.title} onClick={e => e.stopPropagation()}>
            <h3>{confirmState.title}</h3>
            {confirmState.body && <p>{confirmState.body}</p>}
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => setConfirmState(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  const action = confirmState.action;
                  setConfirmState(null);
                  action();
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="toast-stack" aria-live="polite">
        {toasts.map(t => (
          <div
            key={t.id}
            className={`toast${t.tone === "error" ? " error" : t.tone === "warn" ? " warn" : ""}`}
          >
            {t.msg}
          </div>
        ))}
      </div>

      <TeamActivityPopup
        popups={teamPopups}
        onDismiss={dismissTeamPopup}
        onOpenTask={handleOpenTeamTask}
      />
      </div>
      </div>
    </div>
  );
}

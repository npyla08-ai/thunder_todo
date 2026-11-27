import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODEL_FILE = path.join(__dirname, "data", "task-delay-model.json");

let model = null;
try {
  if (fs.existsSync(MODEL_FILE)) {
    model = JSON.parse(fs.readFileSync(MODEL_FILE, "utf8"));
  }
} catch (err) {
  console.error("Failed to load delay model:", err.message);
}

const DAY = 86400000;

export function modelInfo() {
  if (!model) return { available: false };
  return {
    available: true,
    sourceFile: model.meta?.sourceFile,
    rows: model.meta?.rows,
    dateRange: model.meta?.dateRange,
    split: model.meta?.split,
    bestModel: model.meta?.bestModel,
    knownTasks: Object.keys(model.tasks || {}).length,
    metrics: model.metrics || []
  };
}

export function normalizeTaskName(text) {
  return String(text ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/** Match a user's task name against the dataset, including clipped variants. */
export function findKnownTask(text) {
  if (!model?.tasks) return null;
  const key = normalizeTaskName(text);
  if (key.length < 5) return null;

  const tasks = model.tasks;
  if (tasks[key]) return { key, ...tasks[key] };

  // The PDF export clipped some names; accept prefix matches in either
  // direction and choose the most specific one.
  let best = null;
  for (const [taskKey, value] of Object.entries(tasks)) {
    if (taskKey.startsWith(key) || key.startsWith(taskKey)) {
      if (!best || taskKey.length > best.key.length) best = { key: taskKey, ...value };
    }
  }
  return best;
}

/**
 * Dataset-backed advice for a newly added task. Only signals known before the
 * task starts are used; the suggestion comes from historical observed durations.
 */
export function datasetAdvice(text, deadline, now = Date.now()) {
  const task = findKnownTask(text);
  if (!task) return { known: false };

  const recommendedLeadDays = Math.max(1, Number(task.recommendedLeadDays) || 1);
  const plannedDays = deadline ? (deadline - now) / DAY : null;
  const suggestedDeadline = Math.ceil((now + recommendedLeadDays * DAY) / 3600000) * 3600000;

  return {
    known: true,
    source: "dataset",
    taskName: task.name,
    samples: task.samples,
    delayRate: task.delayRate,
    predictedDelayProbability: task.delayRate,
    medianDurationDays: task.medianDurationDays,
    p75DurationDays: task.p75DurationDays,
    recommendedLeadDays,
    confidence: task.confidence,
    plannedDays: plannedDays === null ? null : Math.round(plannedDays * 10) / 10,
    suggestedDeadline,
    shouldWarn: plannedDays !== null && plannedDays < recommendedLeadDays
  };
}

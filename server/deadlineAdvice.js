import { textKey, deadlineKey } from "./db.js";
import { datasetAdvice } from "./delayModel.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function missedAt(entry, now) {
  if (!entry.deadline || entry.outcome === "deleted") return null;
  if (entry.completedAt) return entry.completedAt > entry.deadline ? entry.completedAt : null;
  if (entry.outcome === "missed") return entry.deletedAt || entry.deadline;
  return entry.deadline <= now ? now : null;
}

// Keep evidence of a missed plan when the owner changes its deadline or name.
export function rememberMissedPlan(entry, now) {
  const observedAt = missedAt(entry, now);
  if (!observedAt) return;
  entry.missedPlans ??= [];
  if (!entry.missedPlans.some(plan => plan.textKey === entry.textKey && plan.deadline === entry.deadline)) {
    entry.missedPlans.push({ textKey: entry.textKey, deadline: entry.deadline, observedAt });
  }
}

function matchingMisses(history, key, now) {
  const misses = [];
  for (const entry of history) {
    const plans = (entry.missedPlans || []).filter(plan => plan.textKey === key);
    const observedAt = entry.textKey === key && missedAt(entry, now);
    if (observedAt) plans.push({ deadline: entry.deadline, observedAt });
    for (const plan of plans) {
      misses.push({
        ...plan,
        taskId: entry.taskId,
        lead: Math.max(0, plan.deadline - entry.createdAt),
        elapsed: Math.max(0, plan.observedAt - entry.createdAt)
      });
    }
  }
  return misses;
}

export function latestMissedDeadline(history, text, now) {
  return matchingMisses(history, textKey(text), now).reduce((latest, plan) => Math.max(latest, plan.deadline), 0);
}

// Inspect all tasks the user has at present to compute workload allowance and provide visibility
function schedule(active, durations, typical, now, base) {
  const open = active.filter(task => !task.completed);
  const dated = [];
  let allowance = 0;
  let competing = 0;

  const activeTaskList = open.map(task => {
    const percent = Math.min(100, Math.max(0, Number(task.progress?.at(-1)?.percent) || 0));
    const isOverdue = Boolean(task.deadline && task.deadline <= now);
    return {
      id: task.id,
      text: task.text,
      deadline: task.deadline ?? null,
      isOverdue,
      progressPercent: percent,
      team: Boolean(task.team)
    };
  });

  // Sort active tasks: overdue first, then by deadline ascending, then no-deadline
  activeTaskList.sort((a, b) => {
    if (a.isOverdue && !b.isOverdue) return -1;
    if (!a.isOverdue && b.isOverdue) return 1;
    if (a.deadline && b.deadline) return a.deadline - b.deadline;
    if (a.deadline && !b.deadline) return -1;
    if (!a.deadline && b.deadline) return 1;
    return 0;
  });

  for (const task of open) {
    const percent = Math.min(100, Math.max(0, Number(task.progress?.at(-1)?.percent) || 0));
    const remaining = (median(durations.get(textKey(task.text)) || []) || typical) * (1 - percent / 100);
    if (!remaining) continue;

    if (task.deadline) {
      dated.push({ deadline: task.deadline, allowance: remaining * 0.5 });
    } else {
      allowance += remaining * 0.25;
      competing++;
    }
  }

  for (const task of dated.sort((a, b) => a.deadline - b.deadline)) {
    if (task.deadline > now + base + allowance) break;
    allowance += task.allowance;
    competing++;
  }

  const overdueCount = open.filter(t => t.deadline && t.deadline <= now).length;
  // Overdue tasks take urgent priority and add dedicated focus allowance
  if (overdueCount > 0) {
    allowance += overdueCount * 20 * MINUTE;
  }

  return {
    activeCount: open.length,
    overdueCount,
    competingCount: competing,
    allowance: Math.ceil(allowance / MINUTE) * MINUTE,
    activeTasks: activeTaskList
  };
}

// Callers pass only this account's history and unfinished tasks it can access.
export function deadlineAdvice(history, active, text, deadline, now = Date.now()) {
  const key = textKey(text);
  const dataset = datasetAdvice(text, deadline, now);
  const misses = matchingMisses(history, key, now);
  const lead = deadline - now;

  // History entries for the same task
  const matchingHistory = history.filter(entry => entry.textKey === key);

  // Past planned leads (durations from creation to planned deadline)
  const pastLeads = matchingHistory
    .map(entry => (entry.deadline && entry.createdAt ? entry.deadline - entry.createdAt : null))
    .filter(l => Number.isFinite(l) && l > 0);
  const maxPastLead = pastLeads.length > 0 ? Math.max(...pastLeads) : 0;
  const medianPastLead = median(pastLeads);

  // Past planned deadlines
  const pastDeadlines = matchingHistory
    .map(entry => Number(entry.deadline))
    .filter(d => Number.isFinite(d) && d > 0);
  const maxPastDeadline = pastDeadlines.length > 0 ? Math.max(...pastDeadlines) : 0;

  // Same task with same or lesser deadline duration / date compared to past missed attempts
  const tightMisses = misses.filter(
    plan =>
      deadlineKey(deadline) <= deadlineKey(plan.deadline) ||
      Math.round(lead / MINUTE) <= Math.round(plan.lead / MINUTE)
  );

  // Same task added with same or lesser deadline duration / date compared to past attempts
  const isLesserOrSameAsPastPlan =
    matchingHistory.length > 0 &&
    ((maxPastLead > 0 && Math.round(lead / MINUTE) <= Math.round(maxPastLead / MINUTE)) ||
     (maxPastDeadline > 0 && deadlineKey(deadline) <= deadlineKey(maxPastDeadline)));

  // Collect past durations for tasks completed by the user
  const durations = new Map();
  for (const entry of history) {
    if (!entry.completedAt || !Number.isFinite(entry.createdAt) || entry.completedAt < entry.createdAt) continue;
    if (!durations.has(entry.textKey)) durations.set(entry.textKey, []);
    durations.get(entry.textKey).push(Math.max(MINUTE, entry.completedAt - entry.createdAt));
  }

  const completed = durations.get(key) || [];
  const typicalDuration = median(completed);
  const accountTypical = median([...durations.values()].flat()) || HOUR;

  // Median estimate from past missed plans
  const missedEstimate = median(misses.map(plan => Math.max(plan.elapsed, plan.lead * 1.3, MINUTE)));

  // Base time needed for this task itself
  const personalBase = Math.max(typicalDuration, missedEstimate, medianPastLead || 0);
  const datasetBase = dataset.known ? dataset.suggestedDeadline - now : 0;
  const baseNeeded = Math.max(personalBase, datasetBase, 20 * MINUTE);

  // Inspect all present active tasks
  const workload = schedule(active, durations, accountTypical, now, baseNeeded);

  // Check whether deadline is less than past completion time or less than time needed with current workload
  const isShorterThanPastDuration =
    typicalDuration > 0 &&
    (lead <= typicalDuration || lead < typicalDuration + workload.allowance);

  const hasPastMiss = tightMisses.length > 0;
  const hasWorkloadCrunch = personalBase > 0 && lead < personalBase + workload.allowance;

  // Determine warning condition
  const isHistoryWarning = hasPastMiss || isShorterThanPastDuration || isLesserOrSameAsPastPlan || hasWorkloadCrunch;
  const shouldWarn = isHistoryWarning || Boolean(dataset.shouldWarn);

  if (!shouldWarn) {
    return { warning: false, ...(dataset.known ? { dataset } : {}) };
  }

  // Determine specific reason for the suggestion
  let reasonType = "dataset";
  if (hasPastMiss && isShorterThanPastDuration) {
    reasonType = "both";
  } else if (hasPastMiss) {
    reasonType = "missed_before";
  } else if (isShorterThanPastDuration) {
    reasonType = "took_longer";
  } else if (isLesserOrSameAsPastPlan) {
    reasonType = "same_or_lesser_deadline";
  } else if (hasWorkloadCrunch) {
    reasonType = "workload_conflict";
  }

  // Calculate the best achievable date by analyzing past duration + present active workload
  const latestMiss = misses.reduce((latest, plan) => Math.max(latest, plan.deadline), 0);
  const minimumDeadline = Math.max(
    deadline,
    latestMiss,
    maxPastDeadline > 0 && deadline <= maxPastDeadline ? maxPastDeadline : deadline
  );
  const targetTime = Math.max(minimumDeadline + 15 * MINUTE, now + baseNeeded + workload.allowance);

  // Round up to clean 5-minute boundaries
  const suggestedDeadline = Math.ceil(targetTime / (5 * MINUTE)) * (5 * MINUTE);

  const pastMissedLead = tightMisses[0]?.lead || misses[0]?.lead || maxPastLead || null;
  const pastMissedDeadline = tightMisses[0]?.deadline || misses[0]?.deadline || maxPastDeadline || null;

  return {
    warning: true,
    source: isHistoryWarning ? "history" : "dataset",
    reasonType,
    text,
    deadline,
    originalDeadline: deadline,
    minimumDeadline,
    suggestedDeadline,
    baseNeeded,
    typicalDuration,
    completedCount: completed.length,
    missedCount: new Set(misses.map(plan => plan.taskId)).size,
    tightMissCount: new Set(tightMisses.map(plan => plan.taskId)).size,
    pastMissedLead,
    pastMissedDeadline,
    workload,
    ...(dataset.known ? { dataset } : {})
  };
}

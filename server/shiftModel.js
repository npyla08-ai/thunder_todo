import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "data", "task-shift-model.json");
let model = null;
try {
  model = JSON.parse(fs.readFileSync(file, "utf8"));
} catch (error) {
  console.error("Task shift model unavailable:", error.message);
}

export function shiftModelInfo() {
  return model ? { available: true, ...model.meta, threshold: model.threshold, metrics: model.metrics } : { available: false };
}

export function predictShift({ text, deadline, repeatDays }, now = Date.now()) {
  if (!model) return { available: false };
  const due = Number(deadline);
  if (!Number.isFinite(due) || due <= now) return { available: false, reason: "future_deadline_required" };

  const leadDays = (due - now) / 86400000;
  const [minLead, maxLead] = model.meta.leadDaysRange || [3, 21];
  const limitedRange = leadDays < minLead || leadDays > maxLead;
  const modelLeadDays = Math.max(minLead, Math.min(maxLead, leadDays));
  const name = String(text || "").toLowerCase().replace(/\s*#\d+\b/g, "");
  const words = new Set(name.match(/[a-z]{3,}/g) || []);
  const weights = model.weights;
  let score = model.intercept + (weights.lead_days || 0) * (modelLeadDays / 7);
  if (Array.isArray(repeatDays) && repeatDays.length) score += weights.repeated || 0;
  let matchedWords = 0;
  for (const word of words) {
    const weight = weights[`word=${word}`];
    if (weight !== undefined) {
      score += weight;
      matchedWords++;
    }
  }
  const probability = 1 / (1 + Math.exp(-score));
  return {
    available: true,
    willShift: probability >= model.threshold,
    probability: Math.round(probability * 1000) / 1000,
    threshold: model.threshold,
    limitedEvidence: limitedRange || matchedWords === 0,
    leadDays: Math.round(leadDays * 10) / 10
  };
}

import { useEffect, useState } from "react";
import { api } from "../api.js";

export default function ShiftPrediction({ text, deadline, repeatDays }) {
  const [prediction, setPrediction] = useState(null);

  useEffect(() => {
    const due = new Date(deadline).getTime();
    if (!text.trim() || !deadline || !Number.isFinite(due) || due <= Date.now()) {
      setPrediction(null);
      return;
    }
    let cancelled = false;
    setPrediction(null);
    const timer = setTimeout(() => {
      api("/tasks/shift-prediction", {
        method: "POST",
        body: { text: text.trim(), deadline: due, repeatDays }
      }).then(result => {
        if (!cancelled) setPrediction(result);
      }).catch(() => {
        if (!cancelled) setPrediction(null);
      });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [text, deadline, repeatDays]);

  if (!prediction?.available) return null;
  const percent = Math.round(prediction.probability * 100);
  return (
    <div className={`shift-prediction${prediction.willShift ? " shift-prediction-risk" : ""}`} role="status">
      <strong>{prediction.willShift ? "↗ Possible date shift" : "✓ No date shift predicted"}</strong>
      <span>Estimated shift chance: {percent}%.</span>
      {prediction.limitedEvidence && <span>Limited matching examples for this task or deadline.</span>}
      <small>Based on the training dataset; this is a planning estimate, not a certainty.</small>
    </div>
  );
}

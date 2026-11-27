import { useState } from "react";
import { CalendarIcon } from "./Icons.jsx";
import ShiftPrediction from "./ShiftPrediction.jsx";

export default function SharedTaskForm({ onAdd, pushToast, categories = [], onAddCategory }) {
  const [text, setText] = useState("");
  const [deadline, setDeadline] = useState("");
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState("");
  const [customCategory, setCustomCategory] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [repeatDays, setRepeatDays] = useState([]);
  const [reminderTime, setReminderTime] = useState("");

  async function submit(e) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;

    setBusy(true);
    try {
      const created = await onAdd(
        value,
        deadline ? new Date(deadline).getTime() : null,
        invite.trim(),
        category,
        { repeatDays, reminderTime }
      );
      if (created === false) return; // deadline warning is being reviewed — keep the form as-is
      setText("");
      setDeadline("");
      setInvite("");
      setCategory("");
      setRepeatDays([]);
      setReminderTime("");
    } catch (err) {
      pushToast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="add-form shared-form" onSubmit={submit} autoComplete="off">
      <input
        className="add-text"
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder="Add a team task…"
        maxLength={300}
        required
        aria-label="New shared task"
      />
      <select className="category-select" value={category} onChange={e => { const value = e.target.value; setCategory(value); if (value === "__add__") setAddingCategory(true); }} aria-label="Task category">
        <option value="">No category</option>
        {categories.map(item => <option key={item} value={item}>{item}</option>)}
        <option value="__add__">＋ Add a category…</option>
      </select>
      {addingCategory && <span className="category-new"><input value={customCategory} onChange={e => setCustomCategory(e.target.value)} maxLength={40} placeholder="Category name" aria-label="New category" /><button type="button" className="btn btn-small" onClick={async () => { try { const saved = await onAddCategory(customCategory); setCategory(saved); setCustomCategory(""); setAddingCategory(false); } catch (err) { pushToast(err.message, "error"); } }}>Save</button></span>}
      <label className="deadline-field" title="Optional deadline — a countdown starts at creation">
        <CalendarIcon />
        <input
          type="datetime-local"
          value={deadline}
          onChange={e => setDeadline(e.target.value)}
          aria-label="Shared task deadline (optional)"
        />
      </label>
      <fieldset className="repeat-fields"><legend>Weekly reminder (optional)</legend><div className="repeat-days">{"SMTWTFS".split("").map((day, index) => <label key={index}><input type="checkbox" checked={repeatDays.includes(index)} onChange={e => setRepeatDays(current => e.target.checked ? [...current, index].sort() : current.filter(d => d !== index))} /><span>{day}</span></label>)}</div><input type="time" value={reminderTime} onChange={e => setReminderTime(e.target.value)} aria-label="Reminder time" /></fieldset>
      <input
        className="invite-input"
        value={invite}
        onChange={e => setInvite(e.target.value)}
        placeholder="Invite by email or mobile (optional)"
        maxLength={200}
        aria-label="Invite teammate by email or mobile number"
      />
      <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()}>
        {busy ? "Creating…" : "＋ Add shared task"}
      </button>
      <ShiftPrediction text={text} deadline={deadline} repeatDays={repeatDays} />
    </form>
  );
}

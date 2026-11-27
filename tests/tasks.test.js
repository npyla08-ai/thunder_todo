import test from "node:test";
import assert from "node:assert";
import { makeRequester } from "./requester.js";

test("Task CRUD, Progress & Notes Lifecycle", async t => {
  const req = makeRequester();
  const email = `tasktest_${Date.now()}@example.com`;
  const { data: authData } = await req.request("/auth/signup", {
    method: "POST",
    body: { name: "Task Tester", identifier: email, password: "password123" }
  });
  const token = authData.token;

  let taskId = null;

  await t.test("Creates a new task with deadline", async () => {
    const deadline = Date.now() + 24 * 3600000;
    const res = await req.request("/tasks", {
      method: "POST",
      token,
      body: { text: "Read research paper", deadline }
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.task.text, "Read research paper");
    assert.strictEqual(res.data.task.deadline, deadline);
    assert.strictEqual(res.data.task.completed, false);
    taskId = res.data.task.id;
  });

  await t.test("Updates task text and deadline", async () => {
    const newDeadline = Date.now() + 48 * 3600000;
    const res = await req.request(`/tasks/${taskId}`, {
      method: "PATCH",
      token,
      body: { text: "Read advanced research paper", deadline: newDeadline }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.task.text, "Read advanced research paper");
    assert.strictEqual(res.data.task.deadline, newDeadline);
  });

  await t.test("Progress tracking enforces rules (non-zero, non-decreasing, non-duplicate)", async () => {
    // 0% rejected
    const resZero = await req.request(`/tasks/${taskId}/progress`, {
      method: "POST",
      token,
      body: { percent: 0 }
    });
    assert.strictEqual(resZero.status, 400);

    // Valid progress update to 25%
    const res25 = await req.request(`/tasks/${taskId}/progress`, {
      method: "POST",
      token,
      body: { percent: 25 }
    });
    assert.strictEqual(res25.status, 201);
    assert.strictEqual(res25.data.task.progress.length, 1);
    assert.strictEqual(res25.data.task.progress[0].percent, 25);

    // Duplicate 25% rejected
    const resDup = await req.request(`/tasks/${taskId}/progress`, {
      method: "POST",
      token,
      body: { percent: 25 }
    });
    assert.strictEqual(resDup.status, 409);

    // Backwards to 20% rejected
    const resBack = await req.request(`/tasks/${taskId}/progress`, {
      method: "POST",
      token,
      body: { percent: 20 }
    });
    assert.strictEqual(resBack.status, 409);

    // Valid update to 60%
    const res60 = await req.request(`/tasks/${taskId}/progress`, {
      method: "POST",
      token,
      body: { percent: 60 }
    });
    assert.strictEqual(res60.status, 201);
    assert.strictEqual(res60.data.task.progress.length, 2);
    assert.strictEqual(res60.data.task.progress[1].percent, 60);
  });

  await t.test("Personal progress can save an optional note on its own task", async () => {
    const personal = await req.request("/tasks", {
      method: "POST",
      token,
      body: { text: "Separate personal task" }
    });
    assert.strictEqual(personal.status, 201);
    const separateId = personal.data.task.id;
    const res = await req.request(`/tasks/${separateId}/progress`, {
      method: "POST",
      token,
      body: { percent: 65, note: "Finished only this task" }
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.task.progress[0].note, "Finished only this task");
    assert.strictEqual(res.data.task.notes[0].text, "Finished only this task");
    const list = await req.request("/tasks", { token });
    const original = list.data.tasks.find(item => item.id === taskId);
    assert.strictEqual(original.progress.some(entry => entry.note === "Finished only this task"), false);
    assert.strictEqual(original.notes.some(note => note.text === "Finished only this task"), false);

    const noteId = res.data.task.notes[0].id;
    const edited = await req.request(`/tasks/${separateId}/notes/${noteId}`, {
      method: "PATCH", token, body: { text: "Updated this task note" }
    });
    assert.strictEqual(edited.status, 200);
    assert.strictEqual(edited.data.task.progress[0].note, "Updated this task note");
    const deleted = await req.request(`/tasks/${separateId}/notes/${noteId}`, { method: "DELETE", token });
    assert.strictEqual(deleted.status, 200);
    assert.strictEqual(deleted.data.task.progress[0].note, null);
    const removed = await req.request(`/tasks/${separateId}`, { method: "DELETE", token });
    assert.strictEqual(removed.status, 200);
  });

  let noteId = null;

  await t.test("Adds, edits, and deletes notes on task", async () => {
    // Add note
    const resAdd = await req.request(`/tasks/${taskId}/notes`, {
      method: "POST",
      token,
      body: { text: "Finished chapter 1 & 2" }
    });
    assert.strictEqual(resAdd.status, 201);
    assert.strictEqual(resAdd.data.task.notes.length, 1);
    assert.strictEqual(resAdd.data.task.notes[0].text, "Finished chapter 1 & 2");
    noteId = resAdd.data.task.notes[0].id;

    // Edit note
    const resEdit = await req.request(`/tasks/${taskId}/notes/${noteId}`, {
      method: "PATCH",
      token,
      body: { text: "Finished chapters 1, 2, and 3" }
    });
    assert.strictEqual(resEdit.status, 200);
    assert.strictEqual(resEdit.data.task.notes[0].text, "Finished chapters 1, 2, and 3");

    // Delete note
    const resDel = await req.request(`/tasks/${taskId}/notes/${noteId}`, {
      method: "DELETE",
      token
    });
    assert.strictEqual(resDel.status, 200);
    assert.strictEqual(resDel.data.task.notes.length, 0);
  });

  await t.test("Completes task and archives it", async () => {
    const resComp = await req.request(`/tasks/${taskId}`, {
      method: "PATCH",
      token,
      body: { completed: true }
    });
    assert.strictEqual(resComp.status, 200);
    assert.strictEqual(resComp.data.task.completed, true);
    assert.ok(resComp.data.task.completedAt);
  });

  await t.test("Reverts an archived task with a new deadline while preserving the completed record in the archive", async () => {
    const newDeadline = Date.now() + 7 * 86400000;

    const revertRes = await req.request(`/tasks/${taskId}/revert`, {
      method: "POST",
      token,
      body: { deadline: newDeadline, text: "Read advanced research paper - Part 2", confirmed: true }
    });
    assert.strictEqual(revertRes.status, 201);
    assert.strictEqual(revertRes.data.task.text, "Read advanced research paper - Part 2");
    assert.strictEqual(revertRes.data.task.completed, false);
    assert.strictEqual(revertRes.data.task.deadline, newDeadline);
    assert.strictEqual(revertRes.data.task.revertedFrom, taskId);

    // Verify original completed task remains untouched in the archive
    assert.strictEqual(revertRes.data.originalTask.id, taskId);
    assert.strictEqual(revertRes.data.originalTask.completed, true);

    // List tasks and confirm both active task and archived task exist
    const allTasksRes = await req.request("/tasks", { token });
    const all = allTasksRes.data.tasks;
    const activeOne = all.find(t => t.id === revertRes.data.task.id);
    const archivedOne = all.find(t => t.id === taskId);

    assert.ok(activeOne, "Active reverted copy exists");
    assert.strictEqual(activeOne.completed, false);

    assert.ok(archivedOne, "Archived original record remains in archive");
    assert.strictEqual(archivedOne.completed, true);
  });

  await t.test("Clear archived tasks removes only completed tasks", async () => {
    const resClear = await req.request("/tasks/clear-archived", {
      method: "POST",
      token
    });
    assert.strictEqual(resClear.status, 200);
    assert.strictEqual(resClear.data.removed, 1);

    const resList = await req.request("/tasks", { token });
    // The active task created in the revert step remains, while the archived completed task was removed
    assert.strictEqual(resList.data.tasks.length, 1);
    assert.strictEqual(resList.data.tasks[0].completed, false);
  });
});

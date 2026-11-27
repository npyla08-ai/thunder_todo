import test from "node:test";
import assert from "node:assert";
import { makeRequester } from "./requester.js";

test("Team / Shared Tasks Collaboration & Permissions", async t => {
  const req = makeRequester();

  // Create Owner User
  const ownerEmail = `owner_${Date.now()}@test.com`;
  const { data: ownerAuth } = await req.request("/auth/signup", {
    method: "POST",
    body: { name: "Alice Owner", identifier: ownerEmail, password: "password123" }
  });
  const ownerToken = ownerAuth.token;

  // Create Teammate User
  const memberEmail = `member_${Date.now()}@test.com`;
  const { data: memberAuth } = await req.request("/auth/signup", {
    method: "POST",
    body: { name: "Bob Member", identifier: memberEmail, password: "password123" }
  });
  const memberToken = memberAuth.token;

  let sharedTaskId = null;
  let inviteId = null;

  await t.test("Owner creates a shared task and invites teammate", async () => {
    const res = await req.request("/tasks", {
      method: "POST",
      token: ownerToken,
      body: {
        text: "Design system revamp",
        team: true,
        invite: memberEmail
      }
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.task.team, true);
    assert.strictEqual(res.data.task.role, "owner");
    assert.strictEqual(res.data.invited, "Bob Member");
    sharedTaskId = res.data.task.id;
  });

  await t.test("Teammate views pending invite in /team/invites", async () => {
    const res = await req.request("/team/invites", { token: memberToken });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.invites.length, 1);
    assert.strictEqual(res.data.invites[0].taskId, sharedTaskId);
    assert.strictEqual(res.data.invites[0].from.name, "Alice Owner");
    inviteId = res.data.invites[0].id;
  });

  await t.test("Teammate accepts invite and task appears in their shared tasks", async () => {
    const res = await req.request(`/team/invites/${inviteId}/accept`, {
      method: "POST",
      token: memberToken
    });
    assert.strictEqual(res.status, 200);

    const teamListRes = await req.request("/team/tasks", { token: memberToken });
    assert.strictEqual(teamListRes.status, 200);
    assert.strictEqual(teamListRes.data.tasks.length, 1);
    assert.strictEqual(teamListRes.data.tasks[0].id, sharedTaskId);
    assert.strictEqual(teamListRes.data.tasks[0].role, "member");
  });

  await t.test("Teammate can update progress and add notes", async () => {
    // Member updates progress
    const resProg = await req.request(`/tasks/${sharedTaskId}/progress`, {
      method: "POST",
      token: memberToken,
      body: { percent: 40 }
    });
    assert.strictEqual(resProg.status, 201);
    assert.strictEqual(resProg.data.task.progress[0].by, "Bob Member");

    // Member adds note
    const resNote = await req.request(`/tasks/${sharedTaskId}/notes`, {
      method: "POST",
      token: memberToken,
      body: { text: "Completed the color palette" }
    });
    assert.strictEqual(resNote.status, 201);
    assert.strictEqual(resNote.data.task.notes[0].by, "Bob Member");
  });

  await t.test("Updating progress with note adds a fresh note and preserves prior notes without overwriting", async () => {
    // Member updates progress to 60% with note
    const resProg1 = await req.request(`/tasks/${sharedTaskId}/progress`, {
      method: "POST",
      token: memberToken,
      body: { percent: 60, note: "Built mockup components" }
    });
    assert.strictEqual(resProg1.status, 201);
    const notesAfterFirst = resProg1.data.task.notes;
    assert.strictEqual(notesAfterFirst.length, 2);
    assert.strictEqual(notesAfterFirst[0].text, "Completed the color palette");
    assert.strictEqual(notesAfterFirst[1].text, "Built mockup components");
    assert.strictEqual(notesAfterFirst[1].progressPercent, 60);

    // Next time, update progress to 80% with another new note
    const resProg2 = await req.request(`/tasks/${sharedTaskId}/progress`, {
      method: "POST",
      token: memberToken,
      body: { percent: 80, note: "Wired state management" }
    });
    assert.strictEqual(resProg2.status, 201);
    const notesAfterSecond = resProg2.data.task.notes;
    // Must have 3 notes total now, and earlier notes must be intact
    assert.strictEqual(notesAfterSecond.length, 3);
    assert.strictEqual(notesAfterSecond[0].text, "Completed the color palette");
    assert.strictEqual(notesAfterSecond[1].text, "Built mockup components");
    assert.strictEqual(notesAfterSecond[2].text, "Wired state management");
    assert.strictEqual(notesAfterSecond[2].progressPercent, 80);
    assert.strictEqual(resProg2.data.task.progress[resProg2.data.task.progress.length - 1].note, "Wired state management");
  });

  await t.test("Personal and shared task notes stay on their own task", async () => {
    const personal = await req.request("/tasks", {
      method: "POST",
      token: ownerToken,
      body: { text: "Private planning task" }
    });
    assert.strictEqual(personal.status, 201);
    const personalId = personal.data.task.id;

    const added = await req.request(`/tasks/${personalId}/notes`, {
      method: "POST",
      token: ownerToken,
      body: { text: "Private planning note" }
    });
    assert.strictEqual(added.status, 201);

    const personalList = await req.request("/tasks", { token: ownerToken });
    const sharedList = await req.request("/team/tasks", { token: ownerToken });
    assert.deepStrictEqual(personalList.data.tasks.map(task => task.id), [personalId]);
    assert.deepStrictEqual(personalList.data.tasks[0].notes.map(note => note.text), ["Private planning note"]);
    assert.deepStrictEqual(sharedList.data.tasks.find(task => task.id === sharedTaskId).notes.map(note => note.text), [
      "Completed the color palette", "Built mockup components", "Wired state management"
    ]);
    assert.strictEqual(sharedList.data.tasks.some(task => task.notes.some(note => note.text === "Private planning note")), false);
  });

  await t.test("GET /api/team/activities delivers team task update events with task name and message", async () => {
    // Both Alice (owner) and Bob (member) should have activities logged
    const resOwner = await req.request("/team/activities?since=0", { token: ownerToken });
    assert.strictEqual(resOwner.status, 200);
    assert.ok(Array.isArray(resOwner.data.activities));
    assert.ok(resOwner.data.activities.length >= 2);

    const latest = resOwner.data.activities[resOwner.data.activities.length - 1];
    assert.strictEqual(latest.taskId, sharedTaskId);
    assert.strictEqual(latest.taskText, "Design system revamp");
    assert.match(latest.message, /Wired state management/);

    // Member also receives the activities
    const resMember = await req.request("/team/activities?since=0", { token: memberToken });
    assert.strictEqual(resMember.status, 200);
    assert.ok(resMember.data.activities.length >= 2);
  });

  await t.test("Enforces permissions: Non-owner CANNOT edit or delete the task", async () => {
    // Non-owner trying to rename task -> 403 Forbidden
    const resEdit = await req.request(`/tasks/${sharedTaskId}`, {
      method: "PATCH",
      token: memberToken,
      body: { text: "Unauthorized rename" }
    });
    assert.strictEqual(resEdit.status, 403);

    // Non-owner trying to delete task -> 403 Forbidden
    const resDel = await req.request(`/tasks/${sharedTaskId}`, {
      method: "DELETE",
      token: memberToken
    });
    assert.strictEqual(resDel.status, 403);
  });

  await t.test("Owner can delete shared task successfully", async () => {
    const res = await req.request(`/tasks/${sharedTaskId}`, {
      method: "DELETE",
      token: ownerToken
    });
    assert.strictEqual(res.status, 200);

    // Task is gone for member too
    const resList = await req.request("/team/tasks", { token: memberToken });
    assert.strictEqual(resList.data.tasks.length, 0);
  });

  await t.test("Teammate can update shared task even after owner logs out (independent sessions)", async () => {
    // 1. Owner creates task and invites member
    const resTask = await req.request("/tasks", {
      method: "POST",
      token: ownerToken,
      body: { text: "Independent session test task", team: true, invite: memberEmail }
    });
    assert.strictEqual(resTask.status, 201);
    const tId = resTask.data.task.id;

    // 2. Member accepts invite
    const invRes = await req.request("/team/invites", { token: memberToken });
    const pendingInv = invRes.data.invites.find(i => i.taskId === tId);
    assert.ok(pendingInv);
    await req.request(`/team/invites/${pendingInv.id}/accept`, { method: "POST", token: memberToken });

    // 3. Owner logs out!
    await req.request("/auth/logout", { method: "POST", token: ownerToken });

    // 4. Member updates progress with note while owner is logged off
    const updateRes = await req.request(`/tasks/${tId}/progress`, {
      method: "POST",
      token: memberToken,
      body: { percent: 55, note: "Updated while owner is logged off" }
    });
    assert.strictEqual(updateRes.status, 201);
    assert.strictEqual(updateRes.data.task.progress[0].percent, 55);
    assert.strictEqual(updateRes.data.task.progress[0].note, "Updated while owner is logged off");
    assert.strictEqual(updateRes.data.task.progress[0].by, "Bob Member");
  });
});

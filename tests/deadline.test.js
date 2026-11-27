import test from "node:test";
import assert from "node:assert";
import { makeRequester } from "./requester.js";

test("Deadline Intelligence & Workload Advice", async t => {
  const req = makeRequester();
  const email = `dl_user_${Date.now()}@example.com`;
  const { data: authData } = await req.request("/auth/signup", {
    method: "POST",
    body: { name: "Deadline Tester", identifier: email, password: "password123" }
  });
  const token = authData.token;

  await t.test("Returns warning=false for fresh task with generous deadline", async () => {
    const res = await req.request("/tasks/deadline-check", {
      method: "POST",
      token,
      body: { text: "Learn guitar chords", deadline: Date.now() + 7 * 86400000 }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.warning, false);
  });

  await t.test("Tracks completion duration and warns when same task is re-added with tight deadline", async () => {
    // 1. Create a task
    const taskRes = await req.request("/tasks", {
      method: "POST",
      token,
      body: { text: "Write quarterly review", deadline: Date.now() + 5 * 3600000 }
    });
    const taskId = taskRes.data.task.id;

    // 2. Mark complete
    await req.request(`/tasks/${taskId}`, {
      method: "PATCH",
      token,
      body: { completed: true }
    });

    // 3. Now check deadline for same task with only 20 minutes
    const checkRes = await req.request("/tasks/deadline-check", {
      method: "POST",
      token,
      body: { text: "Write quarterly review", deadline: Date.now() + 20 * 60000 }
    });
    assert.strictEqual(checkRes.status, 200);
    assert.strictEqual(checkRes.data.warning, true);
    assert.strictEqual(checkRes.data.completedCount, 1);
    assert.ok(checkRes.data.suggestedDeadline > Date.now() + 20 * 60000);
  });

  await t.test("Considers active tasks when scheduling best deadline", async () => {
    // Add two active tasks
    await req.request("/tasks", {
      method: "POST",
      token,
      body: { text: "Active task 1", deadline: Date.now() + 2 * 3600000 }
    });
    await req.request("/tasks", {
      method: "POST",
      token,
      body: { text: "Active task 2", deadline: null }
    });

    const checkRes = await req.request("/tasks/deadline-check", {
      method: "POST",
      token,
      body: { text: "Write quarterly review", deadline: Date.now() + 15 * 60000 }
    });

    assert.strictEqual(checkRes.status, 200);
    assert.strictEqual(checkRes.data.warning, true);
    assert.ok(checkRes.data.workload.activeCount >= 2);
    assert.ok(checkRes.data.workload.activeTasks.length >= 2);
  });

  await t.test("Allows task creation when confirmed=true despite tight deadline", async () => {
    const deadline = Date.now() + 30 * 60000;
    const res = await req.request("/tasks", {
      method: "POST",
      token,
      body: { text: "Write quarterly review", deadline, confirmed: true }
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.task.deadline, deadline);
  });
});

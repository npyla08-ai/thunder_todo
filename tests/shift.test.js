import test from "node:test";
import assert from "node:assert/strict";
import { makeRequester } from "./requester.js";
import { predictShift, shiftModelInfo } from "../server/shiftModel.js";

test("Deadline-shift prediction uses a held-out model and task inputs", async () => {
  const info = shiftModelInfo();
  assert.equal(info.available, true);
  assert.equal(info.trainRows + info.testRows, 5000);
  assert.ok(info.trainThrough < info.testFrom);
  assert.equal(info.target, "is_shifted");

  const now = Date.now();
  const input = { text: "Review database indexing", deadline: now + 7 * 86400000, repeatDays: [] };
  const direct = predictShift(input, now);
  assert.equal(direct.available, true);
  assert.ok(direct.probability >= 0 && direct.probability <= 1);
  assert.equal(direct.willShift, direct.probability >= direct.threshold);
  assert.equal(predictShift({ ...input, deadline: null }, now).available, false);

  const req = makeRequester();
  const auth = await req.request("/auth/signup", {
    method: "POST",
    body: { name: "Shift Tester", identifier: `shift_${Date.now()}@example.com`, password: "password123" }
  });
  const token = auth.data.token;
  const modelInfo = await req.request("/model/shift-info", { token });
  assert.equal(modelInfo.status, 200);
  assert.equal(modelInfo.data.testRows, info.testRows);

  const result = await req.request("/tasks/shift-prediction", { method: "POST", token, body: input });
  assert.equal(result.status, 200);
  assert.equal(result.data.available, true);
  assert.ok(Math.abs(result.data.probability - direct.probability) < 0.001);

  const missingDeadline = await req.request("/tasks/shift-prediction", {
    method: "POST", token, body: { text: "Review database indexing" }
  });
  assert.equal(missingDeadline.status, 400);
});

import test from "node:test";
import assert from "node:assert";
import { getDb, saveDb } from "../server/db.js";
import { makeRequester } from "./requester.js";

test("Auth Flow: Signup, Login, Me, Logout and Validation", async t => {
  const req = makeRequester();
  const testId = `user_${Date.now()}@example.com`;
  const password = "securepassword123";

  await t.test("Rejects signup with too short password", async () => {
    const res = await req.request("/auth/signup", {
      method: "POST",
      body: { name: "Short Pass", identifier: `short_${Date.now()}@test.com`, password: "123" }
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.data.error, /Password must be at least 6 characters/);
  });

  await t.test("Rejects signup with invalid identifier", async () => {
    const res = await req.request("/auth/signup", {
      method: "POST",
      body: { name: "Bad Email", identifier: "not-an-email-or-phone", password }
    });
    assert.strictEqual(res.status, 400);
  });

  let token = null;
  let userId = null;
  let newMobile = null;

  await t.test("Signs up successfully with valid credentials", async () => {
    const res = await req.request("/auth/signup", {
      method: "POST",
      body: { name: "Test User", identifier: testId, password }
    });
    assert.strictEqual(res.status, 201);
    assert.ok(res.data.token);
    assert.strictEqual(res.data.user.name, "Test User");
    assert.strictEqual(res.data.user.identifier, testId);
    token = res.data.token;
    userId = res.data.user.id;
  });

  await t.test("Prevents duplicate signup with the same email", async () => {
    const res = await req.request("/auth/signup", {
      method: "POST",
      body: { name: "Duplicate", identifier: testId, password }
    });
    assert.strictEqual(res.status, 409);
  });

  await t.test("Validates session via /auth/me", async () => {
    const res = await req.request("/auth/me", { token });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.user.id, userId);
  });

  await t.test("Rejects /auth/me with invalid or missing token", async () => {
    const res = await req.request("/auth/me", { token: "invalid_token_123" });
    assert.strictEqual(res.status, 401);
  });

  await t.test("Logs in successfully with correct credentials", async () => {
    const res = await req.request("/auth/login", {
      method: "POST",
      body: { identifier: testId, password }
    });
    assert.strictEqual(res.status, 200);
    assert.ok(res.data.token);
    assert.strictEqual(res.data.user.id, userId);
  });

  await t.test("Rejects login with incorrect password", async () => {
    const res = await req.request("/auth/login", {
      method: "POST",
      body: { identifier: testId, password: "wrongpassword123" }
    });
    assert.strictEqual(res.status, 401);
  });

  await t.test("Updates user profile (name and email/mobile)", async () => {
    // 1. Rejects empty name
    const badName = await req.request("/user/profile", {
      method: "PUT",
      token,
      body: { name: "   ", identifier: testId }
    });
    assert.strictEqual(badName.status, 400);

    // 2. Rejects invalid email or mobile
    const badId = await req.request("/user/profile", {
      method: "PUT",
      token,
      body: { name: "New Name", identifier: "invalid-id" }
    });
    assert.strictEqual(badId.status, 400);

    // 3. Successfully updates name and mobile number identifier
    newMobile = "9" + Math.floor(100000000 + Math.random() * 900000000);
    const res = await req.request("/user/profile", {
      method: "PUT",
      token,
      body: { name: "Nikhil Captain", identifier: newMobile }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.user.name, "Nikhil Captain");
    assert.strictEqual(res.data.user.identifier, newMobile);
    assert.strictEqual(res.data.user.identifierType, "mobile");
  });

  await t.test("Updates user password with current password verification", async () => {
    const newPass = "brandnewpassword456";

    // 1. Rejects wrong current password
    const wrongCurrent = await req.request("/user/password", {
      method: "PUT",
      token,
      body: { currentPassword: "wrongCurrentPassword", newPassword: newPass }
    });
    assert.strictEqual(wrongCurrent.status, 400);

    // 2. Rejects new password under 6 characters
    const tooShort = await req.request("/user/password", {
      method: "PUT",
      token,
      body: { currentPassword: password, newPassword: "123" }
    });
    assert.strictEqual(tooShort.status, 400);

    // 3. Successfully updates password
    const ok = await req.request("/user/password", {
      method: "PUT",
      token,
      body: { currentPassword: password, newPassword: newPass }
    });
    assert.strictEqual(ok.status, 200);
    assert.strictEqual(ok.data.ok, true);

    // 4. Verifies login works with new password and new mobile identifier
    const newLogin = await req.request("/auth/login", {
      method: "POST",
      body: { identifier: newMobile, password: newPass }
    });
    assert.strictEqual(newLogin.status, 200);
    assert.strictEqual(newLogin.data.user.name, "Nikhil Captain");
  });

  await t.test("Logs out and invalidates session token", async () => {
    const resLogout = await req.request("/auth/logout", { method: "POST", token });
    assert.strictEqual(resLogout.status, 200);

    const resMe = await req.request("/auth/me", { token });
    assert.strictEqual(resMe.status, 401);
  });
});

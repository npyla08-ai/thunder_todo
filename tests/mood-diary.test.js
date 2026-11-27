import test from "node:test";
import assert from "node:assert";
import { makeRequester } from "./requester.js";

test("User Preferences, Mood Check-in & Diary Lifecycle", async t => {
  const req = makeRequester();
  const email = `mood_${Date.now()}@example.com`;
  const { data: authData } = await req.request("/auth/signup", {
    method: "POST",
    body: { name: "Mood User", identifier: email, password: "password123" }
  });
  const token = authData.token;

  await t.test("Initial preferences are null", async () => {
    const res = await req.request("/user/preferences", { token });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.preferences, null);
  });

  await t.test("Saves user special interests & preferences", async () => {
    const res = await req.request("/user/preferences", {
      method: "PUT",
      token,
      body: {
        likesBikeRides: true,
        favoriteFoods: "Tacos, Margherita Pizza",
        likesOutdoorEating: true,
        sadActivities: "Night bike ride, ambient music",
        happyActivities: "Treating myself, writing diary",
        specialInterests: "Motorcycles, Street Photography"
      }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.preferences.likesBikeRides, true);
    assert.strictEqual(res.data.preferences.favoriteFoods, "Tacos, Margherita Pizza");
    assert.strictEqual(res.data.preferences.likesOutdoorEating, true);
    assert.strictEqual(res.data.preferences.sadActivities, "Night bike ride, ambient music");
  });

  await t.test("Generates personalized suggestions for sad mood based on preferences", async () => {
    const res = await req.request("/mood", {
      method: "POST",
      token,
      body: { mood: "sad", note: "Feeling drained after long meetings" }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.moodLog.mood, "sad");
    assert.strictEqual(res.data.moodLog.note, "Feeling drained after long meetings");

    const sugIds = res.data.suggestions.map(s => s.id);
    assert.ok(sugIds.includes("bike_ride"), "Should include bike ride suggestion because user likes bike rides");
    assert.ok(sugIds.includes("food_outside"), "Should include food suggestion with user favorite foods");
    assert.ok(sugIds.includes("comfort_activity"), "Should include user's sadActivities comfort space");

    const foodSug = res.data.suggestions.find(s => s.id === "food_outside");
    assert.match(foodSug.title, /Tacos, Margherita Pizza/);
  });

  await t.test("Prompts diary note on happy mood and suggests celebration", async () => {
    const res = await req.request("/mood", {
      method: "POST",
      token,
      body: { mood: "happy", note: "Landed the promotion!" }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.promptDiary, true);
    assert.match(res.data.message, /positive energy/);

    const sugIds = res.data.suggestions.map(s => s.id);
    assert.ok(sugIds.includes("capture_gratitude"));
  });

  await t.test("Lists mood history chronologically", async () => {
    const res = await req.request("/mood/history", { token });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.moodLogs.length, 2);
    assert.strictEqual(res.data.moodLogs[0].mood, "happy");
    assert.strictEqual(res.data.moodLogs[1].mood, "sad");
  });

  let diaryId = null;

  await t.test("Creates and stores a diary entry", async () => {
    const res = await req.request("/diary", {
      method: "POST",
      token,
      body: {
        title: "Celebration Day",
        text: "Today I got the promotion and went out for tacos!",
        mood: "happy"
      }
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.diaryEntry.title, "Celebration Day");
    assert.strictEqual(res.data.diaryEntry.mood, "happy");
    diaryId = res.data.diaryEntry.id;
  });

  await t.test("Fetches diary entries list", async () => {
    const res = await req.request("/diary", { token });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.diaryEntries.length, 1);
    assert.strictEqual(res.data.diaryEntries[0].id, diaryId);
  });

  await t.test("Edits a diary entry", async () => {
    const res = await req.request(`/diary/${diaryId}`, {
      method: "PATCH",
      token,
      body: {
        title: "Celebration Day (Updated)",
        text: "Today I got the promotion, celebrated with pizza, and took a night ride!"
      }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.diaryEntry.title, "Celebration Day (Updated)");
    assert.ok(res.data.diaryEntry.updatedAt);
  });

  await t.test("Deletes a diary entry", async () => {
    const resDel = await req.request(`/diary/${diaryId}`, {
      method: "DELETE",
      token
    });
    assert.strictEqual(resDel.status, 200);

    const resList = await req.request("/diary", { token });
    assert.strictEqual(resList.data.diaryEntries.length, 0);
  });
});

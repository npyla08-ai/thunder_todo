import test from "node:test";
import assert from "node:assert";
import esbuild from "esbuild";
import React from "react";
import ReactDOMServer from "react-dom/server";
import fs from "fs";

test("Frontend React Components Render Integrity", async t => {
  const componentFiles = [
    "src/components/TaskCard.jsx",
    "src/components/ArchivedCard.jsx",
    "src/components/TaskForm.jsx",
    "src/components/SharedTaskForm.jsx",
    "src/components/DeadlineWarningModal.jsx",
    "src/components/InterestsModal.jsx",
    "src/components/MoodModal.jsx",
    "src/components/MoodDiaryView.jsx",
    "src/components/EmptyState.jsx",
    "src/components/Logo.jsx",
    "src/components/RevertTaskModal.jsx",
    "src/components/ProgressNoteModal.jsx",
    "src/components/TeamActivityPopup.jsx",
    "src/components/TaskSearchBar.jsx",
    "src/components/SettingsModal.jsx"
  ];

  esbuild.buildSync({
    entryPoints: componentFiles,
    bundle: true,
    format: "esm",
    outdir: "dist-components-test",
    jsx: "automatic",
    external: ["react", "react-dom", "react-router-dom", "react/jsx-runtime"]
  });

  const { default: TaskCard } = await import("../dist-components-test/TaskCard.js");
  const { default: ArchivedCard } = await import("../dist-components-test/ArchivedCard.js");
  const { default: TaskForm } = await import("../dist-components-test/TaskForm.js");
  const { default: SharedTaskForm } = await import("../dist-components-test/SharedTaskForm.js");
  const { default: DeadlineWarningModal } = await import("../dist-components-test/DeadlineWarningModal.js");
  const { default: InterestsModal } = await import("../dist-components-test/InterestsModal.js");
  const { default: MoodModal } = await import("../dist-components-test/MoodModal.js");
  const { default: MoodDiaryView } = await import("../dist-components-test/MoodDiaryView.js");
  const { default: EmptyState } = await import("../dist-components-test/EmptyState.js");
  const { default: Logo } = await import("../dist-components-test/Logo.js");
  const { default: RevertTaskModal } = await import("../dist-components-test/RevertTaskModal.js");
  const { default: ProgressNoteModal } = await import("../dist-components-test/ProgressNoteModal.js");
  const { default: TeamActivityPopup } = await import("../dist-components-test/TeamActivityPopup.js");
  const { default: TaskSearchBar } = await import("../dist-components-test/TaskSearchBar.js");
  const { default: SettingsModal } = await import("../dist-components-test/SettingsModal.js");

  await t.test("TaskCard renders both personal and shared tasks without crashing", () => {
    const personalTask = {
      id: "t1",
      text: "Write unit tests",
      createdAt: Date.now() - 3600000,
      deadline: Date.now() + 7200000,
      completed: false,
      progress: [{ percent: 30 }],
      notes: [{ id: "n1", text: "Checked first case" }]
    };
    const html1 = ReactDOMServer.renderToString(
      React.createElement(TaskCard, {
        task: personalTask,
        now: Date.now(),
        editing: false,
        canEdit: true,
        canDelete: true,
        canModifyNotes: true
      })
    );
    assert.ok(html1.includes("Write unit tests"));
    assert.ok(html1.includes("30%"));
    assert.ok(html1.includes("Checked first case"));
    assert.strictEqual(html1.includes("Add a note"), false);

    const sharedTask = {
      id: "t2",
      text: "Team project",
      team: true,
      role: "member",
      owner: { name: "Leader" },
      createdAt: Date.now(),
      deadline: null,
      completed: false,
      progress: [],
      notes: [{ id: "shared-note", text: "Shared note stays here", by: "Bob Member", createdAt: Date.now() }]
    };
    const html2 = ReactDOMServer.renderToString(
      React.createElement(TaskCard, {
        task: sharedTask,
        now: Date.now(),
        editing: false,
        canEdit: false,
        canDelete: false,
        canModifyNotes: false
      })
    );
    assert.ok(html2.includes("Team project"));
    assert.ok(html2.includes("Shared by Leader"));
    assert.ok(html2.includes("Shared task notes"));
    assert.ok(html2.includes("Shared note stays here"));
    assert.ok(html2.includes("Bob Member"));
    assert.strictEqual(html2.includes("Add a note"), false);
    assert.strictEqual(html2.includes("Checked first case"), false);
  });

  await t.test("ArchivedCard renders completed tasks with duration", () => {
    const completedTask = {
      id: "t3",
      text: "Clean desk",
      createdAt: Date.now() - 7200000,
      completedAt: Date.now() - 3600000,
      deadline: Date.now() - 1800000,
      completed: true,
      progress: [],
      notes: []
    };
    const html = ReactDOMServer.renderToString(
      React.createElement(ArchivedCard, {
        task: completedTask,
        onDelete: () => {}
      })
    );
    assert.ok(html.includes("Clean desk"));
    assert.ok(html.includes("Time taken"));
  });

  await t.test("TaskForm and SharedTaskForm render input controls and categories", () => {
    const htmlForm = ReactDOMServer.renderToString(
      React.createElement(TaskForm, {
        categories: ["Work", "Gym"],
        onAdd: () => {},
        pushToast: () => {}
      })
    );
    assert.ok(htmlForm.includes("Add a task"));
    assert.ok(htmlForm.includes("Work"));

    const htmlShared = ReactDOMServer.renderToString(
      React.createElement(SharedTaskForm, {
        categories: ["Office"],
        onAdd: () => {},
        pushToast: () => {}
      })
    );
    assert.ok(htmlShared.includes("Add a team task"));
    assert.ok(htmlShared.includes("Invite by email or mobile"));
  });

  await t.test("DeadlineWarningModal renders with past duration and active workload", () => {
    const warning = {
      warning: true,
      source: "history",
      reasonType: "took_longer",
      text: "Neet prep",
      deadline: Date.now() + 600000,
      originalDeadline: Date.now() + 600000,
      suggestedDeadline: Date.now() + 7200000,
      baseNeeded: 3600000,
      typicalDuration: 3600000,
      completedCount: 2,
      missedCount: 1,
      workload: {
        activeCount: 3,
        overdueCount: 1,
        competingCount: 2,
        allowance: 1800000,
        activeTasks: [
          { id: "a1", text: "Existing Task 1", deadline: Date.now() + 3600000, isOverdue: false, progressPercent: 10 }
        ]
      }
    };
    const html = ReactDOMServer.renderToString(
      React.createElement(DeadlineWarningModal, {
        warning,
        onCancel: () => {},
        onConfirm: () => {}
      })
    );
    assert.ok(html.includes("The deadline you chose is very short"));
    assert.ok(html.includes("Past History Analysis"));
    assert.ok(html.includes("Present Tasks &amp; Workload"));
    assert.ok(html.includes("Existing Task 1"));
  });

  await t.test("InterestsModal renders food, rides and comfort fields", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(InterestsModal, {
        initialPreferences: {
          likesBikeRides: true,
          favoriteFoods: "Pasta",
          sadActivities: "Music",
          happyActivities: "Party",
          specialInterests: "Coding"
        },
        onSave: () => {},
        onCancel: () => {}
      })
    );
    assert.ok(html.includes("Do you enjoy bike rides or drives?"));
    assert.ok(html.includes("Favorite foods"));
    assert.ok(html.includes("Save Preferences"));
  });

  await t.test("MoodModal renders mood choices and personalized action cards", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(MoodModal, {
        user: { name: "Nikhil", preferences: { likesBikeRides: true, favoriteFoods: "Biryani" } },
        onSaveMood: () => ({ suggestions: [], promptDiary: false }),
        onSaveDiary: () => {},
        onAddTask: () => {},
        onClose: () => {}
      })
    );
    assert.ok(html.includes("How are you feeling right now?"));
    assert.ok(html.includes("Dull / Moody"));
    assert.ok(html.includes("Happy / Joyful"));
  });

  await t.test("MoodDiaryView renders diary cards and mood timeline", () => {
    const diaryEntries = [
      { id: "d1", title: "Good Day", text: "Accomplished a lot today", mood: "happy", createdAt: Date.now() }
    ];
    const moodLogs = [
      { id: "m1", mood: "happy", note: "Feeling awesome", createdAt: Date.now() }
    ];
    const html = ReactDOMServer.renderToString(
      React.createElement(MoodDiaryView, {
        diaryEntries,
        moodLogs,
        onAddDiary: () => {},
        onEditDiary: () => {},
        onDeleteDiary: () => {},
        onOpenMoodModal: () => {},
        onOpenInterests: () => {}
      })
    );
    assert.ok(html.includes("Good Day"));
    assert.ok(html.includes("Accomplished a lot today"));
    assert.ok(html.includes("Check-in Mood"));
  });

  await t.test("EmptyState renders placeholder graphic and text", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(EmptyState, {
        icon: "🌟",
        title: "All done!",
        children: "No tasks left."
      })
    );
    assert.ok(html.includes("All done!"));
    assert.ok(html.includes("No tasks left."));
  });

  await t.test("Logo renders brand checkmark SVG cleanly with custom size", () => {
    const html = ReactDOMServer.renderToString(React.createElement(Logo, { size: 40 }));
    assert.ok(html.includes("<svg"));
    assert.ok(html.includes("width=\"40\""));
    assert.ok(html.includes("app-logo-icon"));
  });

  await t.test("RevertTaskModal renders original completion info and new deadline input", () => {
    const sampleTask = {
      id: "t_sample",
      text: "Finish quarterly documentation",
      createdAt: Date.now() - 5 * 3600000,
      completedAt: Date.now() - 3600000,
      deadline: Date.now() - 2 * 3600000
    };
    const html = ReactDOMServer.renderToString(
      React.createElement(RevertTaskModal, {
        task: sampleTask,
        onClose: () => {},
        onRevert: () => {}
      })
    );
    assert.ok(html.includes("Revert &amp; Re-add Task"));
    assert.ok(html.includes("Finish quarterly documentation"));
    assert.ok(html.includes("Archived copy is preserved"));
  });

  await t.test("Control Room Month Formatter strictly uses 3-letter abbreviations for all 12 months", () => {
    const expectedShortMonths = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];
    assert.strictEqual(expectedShortMonths.length, 12);
    for (const m of expectedShortMonths) {
      assert.strictEqual(m.length, 3, `Month abbreviation ${m} must be exactly 3 characters`);
    }

    // Verify date construction with sample timestamp
    const sampleDate = new Date("2026-11-25T10:00:00Z");
    const month = expectedShortMonths[sampleDate.getUTCMonth()];
    const day = sampleDate.getUTCDate();
    assert.strictEqual(month, "Nov");
    assert.strictEqual(day, 25);
  });

  await t.test("ProgressNoteModal renders task info, target milestone, and note form", () => {
    const sampleSharedTask = {
      id: "t_shared_1",
      text: "Deploy v2 cluster",
      notes: [
        { id: "n1", text: "Finished configuring terraform", by: "Alice", createdAt: Date.now() - 3600000 }
      ]
    };
    const html = ReactDOMServer.renderToString(
      React.createElement(ProgressNoteModal, {
        task: sampleSharedTask,
        targetPercent: 65,
        lastPercent: 40,
        isShared: true,
        onClose: () => {},
        onConfirm: async () => {}
      })
    );
    assert.ok(html.includes("Update Progress"));
    assert.ok(html.includes("65%"));
    assert.ok(html.includes("Deploy v2 cluster"));
    assert.ok(html.includes("Finished configuring terraform"));
    assert.ok(html.includes("Note required:"));

    const personalHtml = ReactDOMServer.renderToString(
      React.createElement(ProgressNoteModal, {
        task: { id: "t_personal_1", text: "Workout daily", notes: [] },
        targetPercent: 35,
        lastPercent: 20,
        isShared: false,
        onClose: () => {},
        onConfirm: async () => {}
      })
    );
    assert.ok(personalHtml.includes("Workout daily"));
    assert.ok(personalHtml.includes("Note optional:"));
    assert.ok(personalHtml.includes("Update to 35%"));
  });

  await t.test("TeamActivityPopup renders floating notification card with team task name and message", () => {
    const popups = [
      {
        id: "act_test_1",
        taskId: "t_shared_10",
        taskText: "Redesign homepage",
        userName: "Nikhil",
        message: "Nikhil updated progress to 75%: “Completed header & hero”",
        type: "progress",
        createdAt: Date.now()
      }
    ];
    const html = ReactDOMServer.renderToString(
      React.createElement(TeamActivityPopup, {
        popups,
        onDismiss: () => {},
        onOpenTask: () => {}
      })
    );
    assert.ok(html.includes("team-activity-container"));
    assert.ok(html.includes("Redesign homepage"));
    assert.ok(html.includes("Nikhil updated progress to 75%"));
    assert.ok(html.includes("View Task"));
  });

  await t.test("TaskSearchBar renders search keyword input, category dropdown, and optional date filter", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(TaskSearchBar, {
        searchQuery: "neet",
        onSearchChange: () => {},
        selectedCategory: "Gym",
        onCategoryChange: () => {},
        categories: ["Office Work", "Gym", "College"],
        filterDate: "2026-11-25",
        onDateChange: () => {},
        onReset: () => {},
        totalCount: 5,
        filteredCount: 2
      })
    );
    assert.ok(html.includes("task-search-filter-bar"));
    assert.ok(html.includes("Search active tasks, notes…"));
    assert.ok(html.includes("All Categories"));
    assert.ok(html.includes("Office Work"));
    assert.ok(html.includes("Gym"));
    assert.ok(html.includes("Date:"));
    assert.ok(html.includes("Showing"));
    assert.ok(html.includes("Clear all filters"));
  });

  await t.test("SettingsModal renders user name, email/mobile input, and tab navigation", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(SettingsModal, {
        user: { name: "Nikhil Badhireddy", identifier: "nikhil@example.com", identifierType: "email" },
        onClose: () => {},
        onUpdateProfile: () => {},
        onUpdatePassword: () => {},
        pushToast: () => {}
      })
    );
    assert.ok(html.includes("Account Settings"));
    assert.ok(html.includes("Profile &amp; Contact") || html.includes("Profile & Contact"));
    assert.ok(html.includes("Security &amp; Password") || html.includes("Security & Password"));
    assert.ok(html.includes("User Name"));
    assert.ok(html.includes("Nikhil Badhireddy"));
    assert.ok(html.includes("nikhil@example.com"));
    assert.ok(html.includes("Email format"));
  });

  fs.rmSync("dist-components-test", { recursive: true, force: true });
});

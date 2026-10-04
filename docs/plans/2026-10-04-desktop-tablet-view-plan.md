# Desktop/tablet view Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Expand the bottom action dock on screens at least 768px wide to show all nine actions without opening More, while preserving the mobile sheet.

**Architecture:** Reuse the current action buttons, IDs, and Alpine More state. Nest the sheet in the action row and use responsive CSS to expose its contents inline on larger screens; keep phone presentation controlled by the existing state.

**Tech Stack:** Hugo HTML template, Tailwind CSS utilities, custom CSS, Vitest.

---

### Task 1: Specify the responsive layout in a regression test

**Files:**
- Modify: `map/src/__tests__/tracking-layout.test.ts`

**Steps:**
1. Assert the stylesheet defines a `min-width: 768px` rule that hides `#more-button`, flattens `#more-sheet`, and styles its action rows.
2. Run `pnpm exec vitest run src/__tests__/tracking-layout.test.ts` in `map` and confirm the test fails because the desktop rule is missing.

### Task 2: Expose the existing actions in the wider-screen dock

**Files:**
- Modify: `layouts/index.html`
- Modify: `map/src/styles/map.css`

**Steps:**
1. Nest `#more-sheet` within `.app-bottom-actions` without changing action IDs or Alpine handlers.
2. Allow the mobile action row to wrap when the sheet opens.
3. At 768px and above, hide More, flatten the sheet wrappers, and size the secondary action buttons to keep all nine controls in one row.
4. Run the focused test and confirm it passes.

### Task 3: Verify the finished change

**Files:**
- Verify: `layouts/index.html`
- Verify: `map/src/styles/map.css`
- Verify: `map/src/__tests__/tracking-layout.test.ts`

**Steps:**
1. Run `task format:check`, `task lint`, `task typecheck`, and `task test`.
2. Run `task build` and inspect the rendered HTML/CSS at phone and tablet/desktop widths.
3. Inspect `git diff` and leave all work uncommitted until the user approves a commit.

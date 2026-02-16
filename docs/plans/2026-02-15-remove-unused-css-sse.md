# Remove Unused SSE CSS Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Remove unused CSS rules tied to the old refresh-rate control and polling modes while preserving SSE status styles.

**Architecture:** Update stylesheet(s) to delete unused selectors after verifying they are no longer referenced in templates/components. Keep SSE status classes intact. Limit scope to CSS cleanup only.

**Tech Stack:** CSS, SPA frontend codebase

---

### Task 1: Locate unused selectors and references

**Files:**
- Modify: CSS files containing `.live-polling`, `.live-sse`, `.live-error`, `#refresh-rate` rules
- Check: Templates/components that previously referenced refresh-rate control

**Step 1: Write the failing test**

No test changes needed for CSS cleanup.

**Step 2: Run test to verify it fails**

No tests required.

**Step 3: Write minimal implementation**

- Search for `.live-polling`, `.live-sse`, `.live-error`, and `#refresh-rate` selectors in stylesheets.
- Remove the unused selector blocks and any related rules tied to the refresh-rate control.
- Verify `live-off`, `live-offline`, `live-streaming`, `live-connecting` selectors remain untouched.

**Step 4: Run test to verify it passes**

No tests required.

**Step 5: Commit**

```bash
git add path/to/updated.css
git commit -m "chore: remove unused live polling styles"
```

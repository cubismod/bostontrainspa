# Info Modal Tailwind Restyle Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Restyle the info button + modal using Tailwind utility classes (icon-only button) and remove the custom CSS rules for them.

**Architecture:** Move presentation into `layouts/index.html` with Tailwind classes; remove `.info-button`/`.info-modal`/`.info-modal-backdrop` styles from `map/src/styles/map.css`. Keep existing JS wiring in `map/src/map.ts` (toggle `hidden` and class for open state).

**Tech Stack:** Hugo templates, Tailwind CSS, TypeScript.

---

### Task 1: Apply Tailwind classes in markup

**Files:**
- Modify: `layouts/index.html`

**Step 1: Write the failing test**

No test harness. Skip.

**Step 2: Update info button**

- Make button icon-only (use `i` glyph).
- Apply Tailwind classes for size, border, hover, focus ring.

**Step 3: Update modal/backdrop**

- Add Tailwind classes for backdrop (`fixed inset-0 bg-black/60 backdrop-blur-sm hidden`).
- Add Tailwind classes for modal card (`fixed left-1/2 top-1/2 ...`).
- Keep ids intact for JS wiring.

**Step 4: Commit**

```bash
```

---

### Task 2: Remove custom modal/button CSS

**Files:**
- Modify: `map/src/styles/map.css`

**Step 1: Write the failing test**

No tests. Skip.

**Step 2: Remove custom rules**

- Remove `.info-button`, `.info-modal`, `.info-modal-backdrop` and related `is-open` styles.

**Step 3: Commit**

```bash
```

---

### Task 3: Verify lint/typecheck/build

**Step 1:** `pnpm -C map lint`

**Step 2:** `pnpm -C map typecheck`

**Step 3:** `pnpm -C map build && hugo`

---

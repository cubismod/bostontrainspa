# ESLint Map Setup Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add ESLint to the `map/` Vite TypeScript app with sensible rules and Taskfile entries.

**Architecture:** Configure ESLint within `map/` using `@typescript-eslint` and `eslint-plugin-import`, with a lightweight config file and scripts. Add Taskfile entries to run linting from the repo root.

**Tech Stack:** ESLint, @typescript-eslint, eslint-plugin-import, Vite, TypeScript, Taskfile.

---

### Task 1: Add ESLint dependencies and config

**Files:**
- Modify: `map/package.json`
- Create: `map/.eslintrc.cjs`
- Create: `map/.eslintignore`

**Step 1: Write the failing test**

No test harness. Skip.

**Step 2: Add ESLint dependencies**

Add to `devDependencies`:
- `eslint`
- `@typescript-eslint/eslint-plugin`
- `@typescript-eslint/parser`
- `eslint-plugin-import`
- `eslint-import-resolver-typescript`

**Step 3: Add ESLint config**

Create `map/.eslintrc.cjs` with:
- Parser: `@typescript-eslint/parser`
- Plugins: `@typescript-eslint`, `import`
- Extends: `eslint:recommended`, `plugin:@typescript-eslint/recommended`, `plugin:import/recommended`, `plugin:import/typescript`
- Rules: `no-console` off, `@typescript-eslint/no-unused-vars` error (ignore `_`), `import/order` simple ordering
- Settings: import resolver for TypeScript

**Step 4: Add eslint ignore**

Create `map/.eslintignore` for `dist`, `node_modules`, and generated files.

**Step 5: Commit**

```bash
git commit -m "chore: add eslint config"
```

---

### Task 2: Add lint scripts and Taskfile entries

**Files:**
- Modify: `map/package.json`
- Modify: `Taskfile.yaml`

**Step 1: Write the failing test**

No test harness. Skip.

**Step 2: Add npm scripts**

Add scripts in `map/package.json`:
- `lint`: `eslint "src/**/*.{ts,js}"`
- `lint:fix`: `eslint "src/**/*.{ts,js}" --fix`

**Step 3: Add Taskfile entries**

Add to root `Taskfile.yaml`:
- `lint`: runs `pnpm -C map lint`
- `lint:fix`: runs `pnpm -C map lint:fix`
- `lint:ci`: runs `pnpm -C map lint`

**Step 4: Commit**

```bash
git commit -m "chore: add lint tasks"
```

---

### Task 3: Verify lint runs

**Files:**
- None

**Step 1: Install deps**

Run: `pnpm -C map install`

**Step 2: Run lint**

Run: `pnpm -C map lint`
Expected: PASS or report violations to fix.

---

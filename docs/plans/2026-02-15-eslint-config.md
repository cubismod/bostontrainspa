# ESLint Config Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add ESLint dependencies, configuration, and ignore rules for the map workspace.

**Architecture:** Introduce ESLint configuration in the `map` package using TypeScript parser and import rules with a simple ordering setup. Update `map/package.json` devDependencies accordingly and ignore build/output artifacts.

**Tech Stack:** ESLint, TypeScript ESLint, eslint-plugin-import

---

### Task 1: Add ESLint dependencies and config

**Files:**
- Modify: `map/package.json`
- Create: `map/.eslintrc.cjs`
- Create: `map/.eslintignore`

**Step 1: Write the failing test**

No test harness. Skip.

**Step 2: Add ESLint dependencies**

Update `devDependencies`:
- `eslint`
- `@typescript-eslint/eslint-plugin`
- `@typescript-eslint/parser`
- `eslint-plugin-import`
- `eslint-import-resolver-typescript`

**Step 3: Add ESLint config**

Create `map/.eslintrc.cjs`:
```js
module.exports = {
  parser: "@typescript-eslint/parser",
  plugins: ["@typescript-eslint", "import"],
  extends: [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended",
    "plugin:import/recommended",
    "plugin:import/typescript",
  ],
  rules: {
    "no-console": "off",
    "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    "import/order": [
      "error",
      {
        "newlines-between": "always",
        alphabetize: { order: "asc", caseInsensitive: true },
        groups: [["builtin", "external"], ["internal"], ["parent", "sibling", "index"]],
      },
    ],
  },
  settings: {
    "import/resolver": {
      typescript: {},
    },
  },
};
```

**Step 4: Add eslint ignore**

Create `map/.eslintignore` with:
```
dist
node_modules
**/*.generated.*
```

**Step 5: Commit**

```bash
git add map/package.json map/.eslintrc.cjs map/.eslintignore
git commit -m "chore: add eslint config"
```

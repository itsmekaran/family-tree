# Family Tree App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a locally-run family tree app: a thin Express server backed by a human-editable JSON file, and a static frontend using the `family-chart` library for a polished, editable, classic family-tree visualization.

**Architecture:** `server/dataStore.js` owns reading/writing/validating `data/family-data.json` (pure functions, no HTTP). `server/index.js` is a thin Express layer (`GET`/`POST /api/family`, plus static file serving) built on top of it. `public/` is a single static page — no build step — that loads `family-chart` and `d3` from their npm packages' UMD bundles via Express static routes, renders the tree, and POSTs edited data back.

**Tech Stack:** Node.js (>=18) + Express 4, `family-chart` (D3-based tree/edit-UI library), `d3` v7 (peer dependency of `family-chart`'s UMD build), Node's built-in `node:test` test runner — no bundler, no frontend framework, no extra test dependency.

**Spec:** `docs/superpowers/specs/2026-10-12-family-tree-app-design.md`

## Global Constraints

- Node.js >= 18 (built-in `fetch` and `node:test` are required; this machine has v24.16.0).
- No TypeScript, no bundler/webpack/vite, no frontend framework. The frontend is one static HTML page + one script + one stylesheet.
- No additional test framework — use Node's built-in `node:test` / `node:assert/strict`.
- Data file lives at `data/family-data.json`, exactly in `family-chart`'s expected shape: `{id: string, data: {gender: "M"|"F", ...}, rels: {parents?, spouses?, children?}}[]`.
- Server default port 3000, overridable via `PORT` env var.
- CommonJS (`require`/`module.exports`) throughout — no `"type": "module"` in `package.json`.

---

### Task 1: Project scaffold + data store module

**Files:**
- Create: `package.json`
- Create: `server/dataStore.js`
- Test: `server/dataStore.test.js`

**Interfaces:**
- Produces: `server/dataStore.js` exports:
  - `createDataStore(dataFilePath: string) -> { loadFamilyData(): Array, saveFamilyData(payload: Array): void }`
  - `validateFamilyData(payload: any) -> string | null` (returns an error message string, or `null` if valid)

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "family-history",
  "version": "1.0.0",
  "private": true,
  "description": "Local family tree app: editable UI backed by a human-editable JSON file.",
  "main": "server/index.js",
  "scripts": {
    "start": "node server/index.js",
    "test": "node --test server"
  },
  "dependencies": {
    "d3": "^7.9.0",
    "express": "^4.21.2",
    "family-chart": "^0.9.0"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run: `npm install`
Expected: `node_modules/express`, `node_modules/family-chart`, and `node_modules/d3` exist; `package-lock.json` is created.

- [ ] **Step 3: Write the failing tests for the data store**

Create `server/dataStore.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createDataStore, validateFamilyData } = require('./dataStore');

function tempFilePath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-chart-test-'));
  return path.join(dir, 'family-data.json');
}

test('loadFamilyData creates an empty array file when none exists', () => {
  const filePath = tempFilePath();
  const store = createDataStore(filePath);
  const data = store.loadFamilyData();
  assert.deepEqual(data, []);
  assert.equal(fs.existsSync(filePath), true);
});

test('saveFamilyData writes valid data and loadFamilyData reads it back', () => {
  const filePath = tempFilePath();
  const store = createDataStore(filePath);
  const person = { id: 'p1', data: { gender: 'F', 'first name': 'Jane' }, rels: {} };
  store.saveFamilyData([person]);
  assert.deepEqual(store.loadFamilyData(), [person]);
});

test('saveFamilyData writes a .bak of the previous version before overwriting', () => {
  const filePath = tempFilePath();
  const store = createDataStore(filePath);
  const first = { id: 'p1', data: { gender: 'F' }, rels: {} };
  const second = { id: 'p2', data: { gender: 'M' }, rels: {} };
  store.saveFamilyData([first]);
  store.saveFamilyData([second]);
  const backup = JSON.parse(fs.readFileSync(`${filePath}.bak`, 'utf8'));
  assert.deepEqual(backup, [first]);
});

test('validateFamilyData rejects a non-array payload', () => {
  assert.equal(typeof validateFamilyData({}), 'string');
});

test('validateFamilyData rejects a person with an invalid gender', () => {
  const error = validateFamilyData([{ id: 'p1', data: { gender: 'X' }, rels: {} }]);
  assert.equal(typeof error, 'string');
});

test('validateFamilyData rejects a person missing an id', () => {
  const error = validateFamilyData([{ data: { gender: 'F' }, rels: {} }]);
  assert.equal(typeof error, 'string');
});

test('validateFamilyData accepts a well-formed payload', () => {
  const error = validateFamilyData([{ id: 'p1', data: { gender: 'F' }, rels: {} }]);
  assert.equal(error, null);
});

test('saveFamilyData throws and leaves the file untouched when payload is invalid', () => {
  const filePath = tempFilePath();
  const store = createDataStore(filePath);
  const good = { id: 'p1', data: { gender: 'F' }, rels: {} };
  store.saveFamilyData([good]);
  assert.throws(() => store.saveFamilyData([{ id: 'p2', data: { gender: 'X' }, rels: {} }]));
  assert.deepEqual(store.loadFamilyData(), [good]);
});
```

- [ ] **Step 4: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL — `Error: Cannot find module './dataStore'` (the module doesn't exist yet).

- [ ] **Step 5: Implement `server/dataStore.js`**

```js
const fs = require('node:fs');
const path = require('node:path');

function isValidGender(value) {
  return value === 'M' || value === 'F';
}

function validateFamilyData(payload) {
  if (!Array.isArray(payload)) {
    return 'Family data must be an array of person records.';
  }
  for (let index = 0; index < payload.length; index++) {
    const person = payload[index];
    if (typeof person !== 'object' || person === null) {
      return `Person at index ${index} must be an object.`;
    }
    if (typeof person.id !== 'string' || person.id.length === 0) {
      return `Person at index ${index} is missing a valid "id".`;
    }
    if (typeof person.data !== 'object' || person.data === null) {
      return `Person at index ${index} is missing a "data" object.`;
    }
    if (!isValidGender(person.data.gender)) {
      return `Person at index ${index} has an invalid "data.gender" (must be "M" or "F").`;
    }
    if (typeof person.rels !== 'object' || person.rels === null) {
      return `Person at index ${index} is missing a "rels" object.`;
    }
  }
  return null;
}

function createDataStore(dataFilePath) {
  const backupFilePath = `${dataFilePath}.bak`;

  function loadFamilyData() {
    if (!fs.existsSync(dataFilePath)) {
      fs.mkdirSync(path.dirname(dataFilePath), { recursive: true });
      fs.writeFileSync(dataFilePath, '[]\n');
      return [];
    }
    return JSON.parse(fs.readFileSync(dataFilePath, 'utf8'));
  }

  function saveFamilyData(payload) {
    const error = validateFamilyData(payload);
    if (error) {
      throw new Error(error);
    }
    fs.mkdirSync(path.dirname(dataFilePath), { recursive: true });
    if (fs.existsSync(dataFilePath)) {
      fs.copyFileSync(dataFilePath, backupFilePath);
    }
    fs.writeFileSync(dataFilePath, `${JSON.stringify(payload, null, 2)}\n`);
  }

  return { loadFamilyData, saveFamilyData };
}

module.exports = { createDataStore, validateFamilyData };
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `npm test`
Expected: PASS — all 8 tests in `server/dataStore.test.js` green.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json server/dataStore.js server/dataStore.test.js
git commit -m "feat: add data store module for family tree JSON persistence"
```

---

### Task 2: Express server

**Files:**
- Create: `server/index.js`
- Test: `server/index.test.js`

**Interfaces:**
- Consumes: `createDataStore(dataFilePath)` from `./dataStore` (Task 1), returning `{ loadFamilyData(), saveFamilyData(payload) }`.
- Produces: `server/index.js` exports `createApp(store) -> express.Application`, with routes:
  - `GET /api/family` → 200, JSON array
  - `POST /api/family` → 200 `{ ok: true }` on success, 400 `{ error: string }` on invalid payload
  - static mounts: `/vendor/family-chart/*` → `node_modules/family-chart/dist/*`, `/vendor/d3/*` → `node_modules/d3/dist/*`, `/*` → `public/*`
  - Running the file directly (`node server/index.js`) starts listening on `process.env.PORT || 3000`.

- [ ] **Step 1: Write the failing tests**

Create `server/index.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('./index');
const { createDataStore } = require('./dataStore');

function tempFilePath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-chart-test-'));
  return path.join(dir, 'family-data.json');
}

function startTestServer() {
  const store = createDataStore(tempFilePath());
  const app = createApp(store);
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('GET /api/family returns an empty array on first run', async () => {
  const { server, baseUrl } = await startTestServer();
  const res = await fetch(`${baseUrl}/api/family`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), []);
  server.close();
});

test('POST /api/family then GET returns the saved data', async () => {
  const { server, baseUrl } = await startTestServer();
  const person = { id: 'p1', data: { gender: 'F', 'first name': 'Jane' }, rels: {} };
  const postRes = await fetch(`${baseUrl}/api/family`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([person]),
  });
  assert.equal(postRes.status, 200);
  assert.deepEqual(await postRes.json(), { ok: true });
  const getRes = await fetch(`${baseUrl}/api/family`);
  assert.deepEqual(await getRes.json(), [person]);
  server.close();
});

test('POST /api/family rejects a malformed payload with 400', async () => {
  const { server, baseUrl } = await startTestServer();
  const res = await fetch(`${baseUrl}/api/family`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ not: 'an array' }),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(typeof body.error, 'string');
  server.close();
});

test('serves the family-chart and d3 UMD bundles as static files', async () => {
  const { server, baseUrl } = await startTestServer();
  const chartRes = await fetch(`${baseUrl}/vendor/family-chart/family-chart.min.js`);
  assert.equal(chartRes.status, 200);
  const d3Res = await fetch(`${baseUrl}/vendor/d3/d3.min.js`);
  assert.equal(d3Res.status, 200);
  server.close();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL — `Error: Cannot find module './index'` (file doesn't exist yet).

- [ ] **Step 3: Implement `server/index.js`**

```js
const path = require('node:path');
const express = require('express');
const { createDataStore } = require('./dataStore');

function createApp(store) {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/family', (req, res) => {
    res.json(store.loadFamilyData());
  });

  app.post('/api/family', (req, res) => {
    try {
      store.saveFamilyData(req.body);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.use('/vendor/family-chart', express.static(
    path.join(__dirname, '..', 'node_modules', 'family-chart', 'dist')
  ));
  app.use('/vendor/d3', express.static(
    path.join(__dirname, '..', 'node_modules', 'd3', 'dist')
  ));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  return app;
}

if (require.main === module) {
  const dataFilePath = path.join(__dirname, '..', 'data', 'family-data.json');
  const store = createDataStore(dataFilePath);
  const app = createApp(store);
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(`Family tree app running at http://localhost:${port}`);
  });
}

module.exports = { createApp };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: PASS — all tests in `server/dataStore.test.js` and `server/index.test.js` green (12 total).

- [ ] **Step 5: Commit**

```bash
git add server/index.js server/index.test.js
git commit -m "feat: add Express server with family API and static vendor routes"
```

---

### Task 3: Frontend (chart, editing, bootstrap flow) + README

**Files:**
- Create: `public/index.html`
- Create: `public/app.js`
- Create: `public/styles.css`
- Create: `README.md`

**Interfaces:**
- Consumes: the running server's `GET /api/family` / `POST /api/family` JSON contract from Task 2; the global `f3` object exposed by `/vendor/family-chart/family-chart.min.js`, specifically `f3.createChart(selector, data)` returning a chart with `.setCardHtml().setCardDisplay(fields)`, `.editTree().setFields(fields).setCardClickOpen(card)` returning an edit-tree object with `.exportData()`, and `.updateTree({initial: true})`; the global `d3` object exposed by `/vendor/d3/d3.min.js`.
- Produces: the complete end-user app. No further tasks consume these files.

- [ ] **Step 1: Write `public/index.html`**

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Family Tree</title>
  <link rel="stylesheet" href="/vendor/family-chart/styles/family-chart.css">
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <div id="toolbar">
    <strong>Family Tree</strong>
    <button id="save-btn">Save</button>
    <span id="status"></span>
  </div>

  <div id="bootstrap" hidden>
    <h1>Start your family tree</h1>
    <p>Add the first person to get started. You'll be able to add parents, spouses, and children from the chart afterward.</p>
    <form id="bootstrap-form">
      <label>First name <input name="first_name" required></label>
      <label>Last name <input name="last_name" required></label>
      <label>Gender
        <select name="gender">
          <option value="F">Female</option>
          <option value="M">Male</option>
        </select>
      </label>
      <button type="submit">Create</button>
    </form>
  </div>

  <div id="FamilyChart"></div>

  <script src="/vendor/d3/d3.min.js"></script>
  <script src="/vendor/family-chart/family-chart.min.js"></script>
  <script src="/app.js"></script>
</body>
</html>
```

- [ ] **Step 2: Write `public/app.js`**

```js
const chartCont = document.querySelector('#FamilyChart');
const bootstrapCont = document.querySelector('#bootstrap');
const bootstrapForm = document.querySelector('#bootstrap-form');
const saveBtn = document.querySelector('#save-btn');
const statusEl = document.querySelector('#status');

let f3EditTree = null;

function setStatus(message, isError) {
  statusEl.textContent = message;
  statusEl.style.color = isError ? '#c0392b' : '';
}

async function loadData() {
  const res = await fetch('/api/family');
  return res.json();
}

async function saveData(data) {
  const res = await fetch('/api/family', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json();
    throw new Error(body.error || 'Save failed');
  }
}

function initChart(data) {
  bootstrapCont.hidden = true;
  chartCont.hidden = false;

  const f3Chart = f3.createChart('#FamilyChart', data);
  const f3Card = f3Chart.setCardHtml()
    .setCardDisplay([['first name', 'last name'], ['birthday', 'deathday']]);
  f3EditTree = f3Chart.editTree()
    .setFields(['first name', 'last name', 'gender', 'birthday', 'deathday', 'birthplace', 'deathplace', 'notes'])
    .setCardClickOpen(f3Card);
  f3Chart.updateTree({ initial: true });
}

async function handleSave() {
  if (!f3EditTree) return;
  try {
    setStatus('Saving…', false);
    await saveData(f3EditTree.exportData());
    setStatus('Saved', false);
  } catch (err) {
    setStatus(err.message, true);
  }
}

bootstrapForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(bootstrapForm);
  const person = {
    id: 'p1',
    data: {
      gender: formData.get('gender'),
      'first name': formData.get('first_name'),
      'last name': formData.get('last_name'),
    },
    rels: {},
  };
  try {
    await saveData([person]);
    window.location.reload();
  } catch (err) {
    setStatus(err.message, true);
  }
});

saveBtn.addEventListener('click', handleSave);

loadData().then((data) => {
  if (data.length === 0) {
    bootstrapCont.hidden = false;
    chartCont.hidden = true;
  } else {
    initChart(data);
  }
});
```

- [ ] **Step 3: Write `public/styles.css`**

```css
:root {
  color-scheme: light dark;
  --app-bg: #f7f5f2;
  --app-fg: #2a2724;
  --app-accent: #8a5a44;
  --app-border: #ddd6cf;
}

@media (prefers-color-scheme: dark) {
  :root {
    --app-bg: #1b1a18;
    --app-fg: #ece7e1;
    --app-accent: #c98a68;
    --app-border: #3a3733;
  }
}

body {
  margin: 0;
  font-family: system-ui, sans-serif;
  background: var(--app-bg);
  color: var(--app-fg);
}

#toolbar {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--app-border);
}

#save-btn {
  background: var(--app-accent);
  color: #fff;
  border: none;
  border-radius: 4px;
  padding: 0.4rem 1rem;
  cursor: pointer;
}

#bootstrap {
  max-width: 420px;
  margin: 3rem auto;
  padding: 1.5rem;
  border: 1px solid var(--app-border);
  border-radius: 8px;
}

#bootstrap label {
  display: block;
  margin-bottom: 0.75rem;
}

#FamilyChart {
  width: 100%;
  height: calc(100vh - 56px);
}

#FamilyChart.f3 {
  --background-color: var(--app-bg);
  --text-color: var(--app-fg);
  --female-color: #c98a9a;
  --male-color: #7fa3b0;
  --genderless-color: #a9a39c;
}
```

- [ ] **Step 4: Start the server and verify automated tests still pass**

Run: `npm test`
Expected: PASS — all 12 tests across both test files still green (this task added no new automated tests; it's UI code exercised manually below).

- [ ] **Step 5: Manual verification pass**

Run: `npm start`, then open `http://localhost:3000` in a browser, and walk through:

1. First load with no `data/family-data.json` → the "Start your family tree" form appears (not the chart).
2. Fill in a first name, last name, pick a gender, click **Create** → page reloads and shows that one person as a card in the tree.
3. Click the card → the edit panel opens; use it to add a spouse, then a child. Fill in birthday/birthplace/notes on at least one person.
4. Click **Save** in the toolbar → status shows "Saved".
5. Reload the page → the same people, relationships, and notes are still there (confirms the round trip through `GET /api/family`).
6. Stop the server, open `data/family-data.json` in a text editor, change one person's `"notes"` value, save the file, restart the server, reload the page, click that person's card → the edited notes text is shown in the edit panel (confirms hand-editing works).
7. Confirm `data/family-data.json.bak` exists and holds the previous version of the data (from step 4's save).

- [ ] **Step 6: Write `README.md`**

```markdown
# Family Tree

A local, editable family tree app. Runs on your machine only.

## Run it

\`\`\`
npm install
npm start
\`\`\`

Then open http://localhost:3000.

## Editing

- **In the browser:** click any person's card to add relatives or edit their
  details (name, birthday, deathday, birthplace, deathplace, notes). Click
  **Save** in the top bar to write your changes to `data/family-data.json`.
- **By hand:** `data/family-data.json` is plain, pretty-printed JSON. You can
  edit it directly in a text editor any time the server isn't actively
  writing to it; reload the page (or restart the server) to pick up your
  changes. Every save from the browser keeps one backup at
  `data/family-data.json.bak`.

## Tests

\`\`\`
npm test
\`\`\`
```

- [ ] **Step 7: Commit**

```bash
git add public/index.html public/app.js public/styles.css README.md
git commit -m "feat: add family tree frontend with editing and bootstrap flow"
```

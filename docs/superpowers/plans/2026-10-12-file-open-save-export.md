# File Open/Save-As + Export Report Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user open and save-in-place any `.json` family-tree file from anywhere on disk (not just the server's managed file), and export a standalone, human-readable HTML report.

**Architecture:** Entirely frontend. `public/app.js` gains a `currentFileHandle` variable tracking an optionally-open `FileSystemFileHandle`; Open/Save/Save-As branch on whether the File System Access API is available and whether a handle is currently held, falling back to a plain file input (Open) or a browser download (Save As) where it isn't. Export Report is unrelated to file-handle state — it just serializes the currently-loaded data into a styled HTML string and downloads it.

**Tech Stack:** Plain browser JS (File System Access API: `showOpenFilePicker`, `showSaveFilePicker`, `FileSystemFileHandle.createWritable`), no new dependencies, no server changes.

**Spec:** `docs/superpowers/specs/2026-10-12-file-open-save-export-design.md`

## Global Constraints

- Frontend-only: `public/app.js`, `public/index.html`, `public/styles.css`. No changes to `server/*` and no new npm dependencies.
- Feature-detect `window.showOpenFilePicker` / `window.showSaveFilePicker` before use; always provide a working fallback (plain `<input type="file">` for Open, a Blob-based download for Save As) for browsers without the API.
- A cancelled file picker throws `DOMException` with `.name === 'AbortError'` — this must be silently ignored, never surfaced as an error to the user.
- Client-side validation duplicates the shape-check from `server/dataStore.js`'s `validateFamilyData` (same rules: array of `{id: non-empty string, data: {gender: "M"|"F", ...}, rels: object}`) — this is a deliberate, small, pure duplication (no network round-trip, no shared-module system exists between frontend and backend in this app).
- No automated test coverage is possible for file-picker/download/FS-Access-API behavior (real-browser-only). Each task's verification step is: confirm the JS has no syntax errors via `node --check`, then a manual browser pass (steps given in each task) — the manual pass is for you, the person running this plan, to do after implementation; an implementing agent without real browser access should stop at the syntax check and say so.

---

### Task 1: Open, Save (extended), and Save As

**Files:**
- Modify: `public/index.html` (toolbar buttons, hidden file input)
- Modify: `public/app.js` (new DOM lookups, `currentFileHandle` state, client-side validation, `initChart` fix, Open/Save/Save-As logic)
- Modify: `public/styles.css` (shared button class for the now-4 toolbar buttons)

**Interfaces:**
- Produces: `triggerDownload(content: string, filename: string, mimeType: string): void` — Task 2 reuses this for the report download.
- Produces: `currentFileHandle` (module-level variable, `FileSystemFileHandle | null`) and `f3EditTree` (already existed) — Task 2 reads `f3EditTree.exportData()` the same way this task does.

- [ ] **Step 1: Modify `public/index.html` — add toolbar buttons and the fallback file input**

Replace the current toolbar block:

```html
  <div id="toolbar">
    <strong>Family Tree</strong>
    <button id="save-btn">Save</button>
    <span id="status"></span>
  </div>
```

with:

```html
  <div id="toolbar">
    <strong>Family Tree</strong>
    <button id="open-btn" class="btn">Open</button>
    <button id="save-btn" class="btn">Save</button>
    <button id="save-as-btn" class="btn">Save As</button>
    <span id="status"></span>
  </div>
  <input type="file" id="open-file-input" accept="application/json,.json" hidden>
```

- [ ] **Step 2: Modify `public/styles.css` — turn the single-button rule into a shared class**

Replace:

```css
#save-btn {
  background: var(--app-accent);
  color: #fff;
  border: none;
  border-radius: 4px;
  padding: 0.4rem 1rem;
  cursor: pointer;
}
```

with:

```css
.btn {
  background: var(--app-accent);
  color: #fff;
  border: none;
  border-radius: 4px;
  padding: 0.4rem 1rem;
  cursor: pointer;
}
```

- [ ] **Step 3: Modify `public/app.js` — add new DOM lookups and file-handle state**

Replace the top of the file:

```js
const chartCont = document.querySelector('#FamilyChart');
const bootstrapCont = document.querySelector('#bootstrap');
const bootstrapForm = document.querySelector('#bootstrap-form');
const saveBtn = document.querySelector('#save-btn');
const statusEl = document.querySelector('#status');

let f3EditTree = null;
```

with:

```js
const chartCont = document.querySelector('#FamilyChart');
const bootstrapCont = document.querySelector('#bootstrap');
const bootstrapForm = document.querySelector('#bootstrap-form');
const saveBtn = document.querySelector('#save-btn');
const openBtn = document.querySelector('#open-btn');
const saveAsBtn = document.querySelector('#save-as-btn');
const openFileInput = document.querySelector('#open-file-input');
const statusEl = document.querySelector('#status');

let f3EditTree = null;
let currentFileHandle = null;
```

- [ ] **Step 4: Modify `public/app.js` — make `initChart` safe to call more than once**

Replace:

```js
function initChart(data) {
  bootstrapCont.hidden = true;
  chartCont.hidden = false;

  const f3Chart = f3.createChart('#FamilyChart', data);
```

with:

```js
function initChart(data) {
  bootstrapCont.hidden = true;
  chartCont.hidden = false;
  chartCont.innerHTML = '';

  const f3Chart = f3.createChart('#FamilyChart', data);
```

`family-chart`'s `createChart` appends a new SVG/HTML tree into the container without clearing it first — calling it a second time (which Open now does, whenever a file is opened after the chart is already showing) would otherwise stack a duplicate chart on top of the old one.

- [ ] **Step 5: Modify `public/app.js` — add client-side validation, download helper, and replace `handleSave`**

Replace:

```js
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
```

with:

```js
function triggerDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function isValidGenderValue(value) {
  return value === 'M' || value === 'F';
}

function validateFamilyDataClient(payload) {
  if (!Array.isArray(payload)) {
    return 'File must contain an array of person records.';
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
    if (!isValidGenderValue(person.data.gender)) {
      return `Person at index ${index} has an invalid "data.gender" (must be "M" or "F").`;
    }
    if (typeof person.rels !== 'object' || person.rels === null) {
      return `Person at index ${index} is missing a "rels" object.`;
    }
  }
  return null;
}

function loadParsedData(data) {
  const error = validateFamilyDataClient(data);
  if (error) {
    throw new Error(error);
  }
  initChart(data);
}

async function writeToHandle(handle, data) {
  const writable = await handle.createWritable();
  await writable.write(`${JSON.stringify(data, null, 2)}\n`);
  await writable.close();
}

async function handleSave() {
  if (!f3EditTree) return;
  const data = f3EditTree.exportData();
  try {
    setStatus('Saving…', false);
    if (currentFileHandle) {
      await writeToHandle(currentFileHandle, data);
      setStatus(`Saved to ${currentFileHandle.name}`, false);
    } else {
      await saveData(data);
      setStatus('Saved', false);
    }
  } catch (err) {
    setStatus(err.message, true);
  }
}

async function openFile() {
  try {
    if (window.showOpenFilePicker) {
      const [handle] = await window.showOpenFilePicker({
        types: [{ description: 'Family tree JSON', accept: { 'application/json': ['.json'] } }],
      });
      const file = await handle.getFile();
      const data = JSON.parse(await file.text());
      loadParsedData(data);
      currentFileHandle = handle;
      setStatus(`Opened ${file.name}`, false);
    } else {
      openFileInput.click();
    }
  } catch (err) {
    if (err.name === 'AbortError') return;
    setStatus(err.message, true);
  }
}

async function handleSaveAs() {
  if (!f3EditTree) return;
  const data = f3EditTree.exportData();
  try {
    if (window.showSaveFilePicker) {
      const handle = await window.showSaveFilePicker({
        suggestedName: 'family-data.json',
        types: [{ description: 'Family tree JSON', accept: { 'application/json': ['.json'] } }],
      });
      await writeToHandle(handle, data);
      currentFileHandle = handle;
      setStatus(`Saved to ${handle.name}`, false);
    } else {
      triggerDownload(`${JSON.stringify(data, null, 2)}\n`, 'family-data.json', 'application/json');
      setStatus('Downloaded family-data.json', false);
    }
  } catch (err) {
    if (err.name === 'AbortError') return;
    setStatus(err.message, true);
  }
}
```

- [ ] **Step 6: Modify `public/app.js` — wire up the new buttons and the fallback file input**

Replace:

```js
saveBtn.addEventListener('click', handleSave);
```

with:

```js
saveBtn.addEventListener('click', handleSave);
saveAsBtn.addEventListener('click', handleSaveAs);
openBtn.addEventListener('click', openFile);

openFileInput.addEventListener('change', async () => {
  const file = openFileInput.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    loadParsedData(data);
    currentFileHandle = null;
    setStatus(`Opened ${file.name} (read-only — Save will create a new download)`, false);
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    openFileInput.value = '';
  }
});
```

- [ ] **Step 7: Verify no syntax errors**

Run: `node --check public/app.js`
Expected: no output, exit code 0.

Run: `npm test`
Expected: all 12 existing tests still pass (this task touches no server code, but confirms nothing else broke).

- [ ] **Step 8: Commit**

```bash
git add public/index.html public/app.js public/styles.css
git commit -m "feat: add Open/Save As for arbitrary files via File System Access API"
```

- [ ] **Step 9: Manual browser verification (for you to run after implementation — not verifiable by an agent without real browser access)**

1. Start the server (`npm start`), open `http://localhost:3000` in Chrome or Edge.
2. Click **Open**, pick a `.json` file from somewhere other than this project's `data/` folder (e.g. your Desktop) containing valid family-tree data — confirm it loads into the chart.
3. Edit a person's details, click **Save**, then open that same file in a text editor — confirm it was updated in place (not `data/family-data.json`).
4. Click **Save As**, pick a new filename/location — confirm a new file is created there, then make another edit and click **Save** — confirm it now writes to the new location, not the first one.
5. Try opening a file containing invalid JSON, or valid JSON that isn't an array of person records — confirm a clear error message appears in the toolbar and the chart doesn't break.
6. In Firefox (no File System Access API): click **Open**, confirm the browser's native file-picker dialog appears instead and a chosen file still loads; click **Save** afterward and confirm it downloads a new copy rather than erroring.
7. Click **Open**, then press Escape (or Cancel) in the picker dialog — confirm no error message appears and the current chart/state is unchanged.
8. Click **Save As**, then press Escape (or Cancel) in the picker dialog — confirm no error message appears.
9. Open file A, then click **Open** again and pick a different file B without reloading the page — confirm exactly one chart is displayed (no stacked/duplicate chart), showing file B's data.
10. If your browser prompts for write permission when saving to a handle (Chrome sometimes shows a "Save changes to…?" prompt), deny it once — confirm a clear error message appears and the app remains usable afterward.

---

### Task 2: Export Report

**Files:**
- Modify: `public/index.html` (toolbar button)
- Modify: `public/app.js` (report builder and handler)
- Modify: `README.md` (document Open/Save As and the export report)

**Interfaces:**
- Consumes: `triggerDownload(content, filename, mimeType)` from Task 1; `f3EditTree.exportData()` (existing).
- Produces: nothing further tasks depend on (final task in this plan).

- [ ] **Step 1: Modify `public/index.html` — add the Export Report button**

Replace:

```html
    <button id="save-as-btn" class="btn">Save As</button>
    <span id="status"></span>
```

with:

```html
    <button id="save-as-btn" class="btn">Save As</button>
    <button id="export-btn" class="btn">Export Report</button>
    <span id="status"></span>
```

- [ ] **Step 2: Modify `public/app.js` — add the report builder and handler**

Add this block right after the `writeToHandle` function definition (before `async function handleSave`):

```js
function escapeHtml(value) {
  const chars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => chars[ch]);
}

function personLabel(person) {
  const first = person.data['first name'] || '';
  const last = person.data['last name'] || '';
  const name = `${first} ${last}`.trim();
  return name || '(unnamed)';
}

function namesFor(ids, data) {
  return (ids || [])
    .map((id) => data.find((p) => p.id === id))
    .filter(Boolean)
    .map(personLabel);
}

function buildReportHtml(data) {
  const generatedOn = new Date().toLocaleString();
  const sections = data.map((person) => {
    const parents = namesFor(person.rels.parents, data);
    const spouses = namesFor(person.rels.spouses, data);
    const children = namesFor(person.rels.children, data);
    const relLines = [];
    if (parents.length) relLines.push(`Parents: ${parents.join(', ')}`);
    if (spouses.length) relLines.push(`Spouse: ${spouses.join(', ')}`);
    if (children.length) relLines.push(`Children: ${children.join(', ')}`);
    const dates = [person.data.birthday, person.data.deathday].filter(Boolean).join(' – ');
    const places = [person.data.birthplace, person.data.deathplace].filter(Boolean).join(' / ');
    return `
      <section class="person">
        <h2>${escapeHtml(personLabel(person))}</h2>
        ${dates ? `<p class="meta">${escapeHtml(dates)}</p>` : ''}
        ${places ? `<p class="meta">${escapeHtml(places)}</p>` : ''}
        ${relLines.length ? `<p class="rels">${escapeHtml(relLines.join(' · '))}</p>` : ''}
        ${person.data.notes ? `<p class="notes">${escapeHtml(person.data.notes)}</p>` : ''}
      </section>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Family Tree Report</title>
<style>
  body { font-family: Georgia, 'Times New Roman', serif; max-width: 700px; margin: 2rem auto; padding: 0 1rem; color: #222; background: #fff; }
  h1 { font-size: 1.6rem; border-bottom: 2px solid #222; padding-bottom: 0.5rem; }
  .generated { color: #666; font-size: 0.85rem; margin-bottom: 2rem; }
  .person { margin-bottom: 1.5rem; padding-bottom: 1rem; border-bottom: 1px solid #ccc; }
  .person h2 { margin: 0 0 0.25rem; font-size: 1.15rem; }
  .meta { margin: 0.1rem 0; color: #444; }
  .rels { margin: 0.4rem 0; font-style: italic; }
  .notes { margin: 0.4rem 0; white-space: pre-wrap; }
  @media print { body { margin: 0; } }
</style>
</head>
<body>
  <h1>Family Tree Report</h1>
  <p class="generated">Generated on ${escapeHtml(generatedOn)}</p>
  ${sections}
</body>
</html>`;
}

function handleExportReport() {
  if (!f3EditTree) return;
  const html = buildReportHtml(f3EditTree.exportData());
  triggerDownload(html, 'family-tree-report.html', 'text/html');
  setStatus('Report downloaded', false);
}
```

- [ ] **Step 3: Modify `README.md` — document Open/Save As and the export report**

Replace:

```markdown
## Editing

- **In the browser:** click any person's card to add relatives or edit their
  details (name, birthday, deathday, birthplace, deathplace, notes). Click
  **Save** in the top bar to write your changes to `data/family-data.json`.
- **By hand:** `data/family-data.json` is plain, pretty-printed JSON. You can
  edit it directly in a text editor any time the server isn't actively
  writing to it; reload the page (or restart the server) to pick up your
  changes. Every save from the browser keeps one backup at
  `data/family-data.json.bak`.
```

with:

```markdown
## Editing

- **In the browser:** click any person's card to add relatives or edit their
  details (name, birthday, deathday, birthplace, deathplace, notes). Click
  **Save** in the top bar to write your changes to `data/family-data.json`.
- **By hand:** `data/family-data.json` is plain, pretty-printed JSON. You can
  edit it directly in a text editor any time the server isn't actively
  writing to it; reload the page (or restart the server) to pick up your
  changes. Every save from the browser keeps one backup at
  `data/family-data.json.bak`.

## Opening and saving other files

In Chrome or Edge, **Open** lets you load any `.json` family-tree file from
anywhere on your disk — not just this project's `data/` folder — and
**Save** then writes back to that exact file. **Save As** lets you pick a
new file to start saving to instead. In browsers without this capability
(e.g. Firefox), **Open** still works as a normal file picker, but **Save**
afterward downloads a new copy each time rather than writing in place.

## Exporting a readable report

Click **Export Report** to download a standalone `family-tree-report.html`
file listing every person's details and relationships in plain language —
readable in any browser without this app running, and good for printing or
sharing. To get a PDF, open the downloaded file and use your browser's
Print dialog ("Save as PDF").
```

- [ ] **Step 4: Modify `public/app.js` — wire up the Export Report button**

Replace:

```js
openBtn.addEventListener('click', openFile);
```

with:

```js
openBtn.addEventListener('click', openFile);
exportBtn.addEventListener('click', handleExportReport);
```

And add the DOM lookup alongside the others from Task 1's Step 3 — replace:

```js
const openFileInput = document.querySelector('#open-file-input');
```

with:

```js
const openFileInput = document.querySelector('#open-file-input');
const exportBtn = document.querySelector('#export-btn');
```

- [ ] **Step 5: Verify no syntax errors**

Run: `node --check public/app.js`
Expected: no output, exit code 0.

Run: `npm test`
Expected: all 12 existing tests still pass.

- [ ] **Step 6: Commit**

```bash
git add public/index.html public/app.js README.md
git commit -m "feat: add standalone HTML export report"
```

- [ ] **Step 7: Manual browser verification (for you to run after implementation)**

1. With a tree loaded (a few people, at least one with parents/spouse/children and a notes field filled in), click **Export Report**.
2. Open the downloaded `family-tree-report.html` directly in a browser — **do not** go through `http://localhost:3000` — confirm it's fully readable: every person's name, dates, places, relationships (spelled out by name, not by ID), and notes appear correctly, and the page looks intentionally designed, not like a raw data dump.
3. Use the browser's Print dialog ("Save as PDF") on that report page — confirm it produces a clean, readable PDF.
4. Export a report for a person with no recorded parents, spouse, or children — confirm the report simply omits the relationships line for that person rather than showing an error or blank section.

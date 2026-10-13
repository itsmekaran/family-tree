# File Open/Save-As + Export Report — Design

## Goal

Extend the existing family tree app (spec: `2026-10-12-family-tree-app-design.md`)
with three capabilities, all frontend-only:

1. **Open** any `.json` family-tree file from disk, not just the server's
   managed `data/family-data.json`.
2. **Save As** to pick a new file location; subsequent Saves go there.
3. **Export report** — a separate, standalone, human-readable HTML document
   listing every person's details and relationships, downloadable and
   readable without this app running.

No server routes, dependencies, or data-format changes are required. Scope
is `public/index.html`, `public/app.js`, `public/styles.css` only.

## Open

A new toolbar button. On click:

- Feature-detect `window.showOpenFilePicker`.
  - **Available (Chrome/Edge/Opera):** call `showOpenFilePicker({types: [{description: 'Family tree JSON', accept: {'application/json': ['.json']}}]})`. Read the returned `FileSystemFileHandle`'s content (`handle.getFile()` → `.text()`), `JSON.parse` it, validate it (see Validation below), and on success load it into the chart (re-render via `f3.createChart` with the new data, rewiring `editTree`/`setCardHtml` same as initial load) and store the handle in a module-level `currentFileHandle` variable.
  - **Unavailable (Firefox/Safari):** fall back to a hidden `<input type="file" accept=".json">`. Read via `FileReader.readAsText`, same `JSON.parse` + validate + load. No handle is stored (`currentFileHandle` stays `null`) since a plain file input gives content only, never a writable reference.
- On parse or validation failure, show the error in the existing `#status` element (same pattern as save errors) and do not touch the currently-loaded chart.

### Validation

A small client-side copy of the server's `validateFamilyData` shape-check
(array of `{id, data:{gender:'M'|'F'}, rels:{}}`) runs before loading any
opened file into the chart. This is a deliberate, small duplication of
`server/dataStore.js`'s `validateFamilyData` (~15 lines, pure, no I/O) rather
than a network round-trip to the server for a synchronous check, or a shared
module — there is no bundler or shared-module system between frontend and
backend in this app (plain scripts, by design), so introducing one just to
dedupe 15 lines isn't worth it. Both copies validate the exact same shape
documented in the original spec; if that shape ever changes, both need
updating.

## Save (extended) and Save As (new)

**Save** (existing button): if `currentFileHandle` is set, write directly to
it via `const w = await currentFileHandle.createWritable(); await w.write(JSON.stringify(data, null, 2)); await w.close();` and show "Saved to `<filename>`". If no handle is set (default state, or FS Access API unsupported), fall back to the existing behavior unchanged: `POST /api/family`, server writes `data/family-data.json` with its `.bak` backup exactly as before.

**Save As** (new button): always prompts a location.
- **Available:** `showSaveFilePicker({suggestedName: 'family-data.json', types: [...]})` → write the current data to the returned handle → **set this as the new `currentFileHandle`** so future plain Saves go there.
- **Unavailable:** build a `Blob` of the current JSON and trigger a download via a temporary `<a download>` element — a fresh copy each time, since there's no handle to remember and no way to write in place.

## Export Report (new, separate from Save)

A new toolbar button, conceptually unrelated to Open/Save. On click:

- Take the current data (`f3EditTree.exportData()`).
- Build a self-contained HTML string: a title, a "generated on `<date>`" line, then one section per person with: full name, gender, birth/death dates and places, notes, and relationships spelled out in words by resolving related IDs to names (e.g. "Parents: Jane Doe, John Doe · Spouse: Priya Mal · Children: Sam Mal, Lee Mal"). Inline `<style>` block: serif body font, print-friendly margins, clean black-on-white — this document is meant to be opened and read (or printed) independent of the app, by people who don't use it.
- Trigger a download of this HTML as `family-tree-report.html` via the same `Blob` + `<a download>` pattern as the Save As fallback.
- No PDF-generation library is added. The README documents that opening the downloaded HTML file and using the browser's native Print dialog ("Save as PDF") produces a PDF version.

## Error Handling

- Malformed/corrupt JSON on Open → caught, surfaced via `#status`, chart unchanged.
- Valid JSON but wrong shape on Open → same, via the client-side validator.
- `createWritable()`/`write()` failures on Save (e.g. the picked file was deleted or permissions changed) → caught, surfaced via `#status`, exactly like existing POST-failure handling.
- FS Access API calls throw `AbortError` when the user cancels a picker — this is not an error and must not surface a message; just no-op.

## Testing

Identical constraint to the original frontend task: file pickers, downloads,
and the File System Access API are real-browser-only concerns with no
automated test coverage available in this Node-based test suite. This is a
manual-verification task:

1. Open a `.json` file from an arbitrary location (e.g. the Desktop, not `data/`) in Chrome/Edge — confirm it loads into the chart.
2. Edit a person, click Save, confirm (by reading the file on disk afterward) that the *same* file was updated in place, not `data/family-data.json`.
3. Save As to a new location — confirm a new file is created there and that subsequent Saves go there instead.
4. Click Export report, open the downloaded HTML file directly (app not running) — confirm it's readable and complete.
5. Attempt to open a corrupted/malformed JSON file — confirm a clear error message, not a crash.
6. Repeat a basic Open (file-input fallback) and Save As (download fallback) pass in Firefox to confirm the degraded-but-functional path works.

## Out of Scope

- GEDCOM import/export (rejected during scoping — plain JSON in, HTML report out).
- A managed multi-tree registry/dropdown (rejected — "open any file from disk" was the explicit choice over a server-managed list).
- Any new server endpoints, dependencies, or changes to the data file's shape.

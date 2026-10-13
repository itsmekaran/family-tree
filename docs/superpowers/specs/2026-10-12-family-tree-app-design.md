# Family Tree App — Design

## Goal

A locally-run app for building and maintaining a family history tree: editable
through a polished web UI, visualized as a classic top-down family tree, and
backed by a single human-editable JSON file so the data can also be edited by
hand in a text editor between sessions.

Scope: single user, local machine only, no hosting, no accounts. Starting
from scratch (no existing GEDCOM/spreadsheet import). Originally scoped for
well under 50 people; in practice the tree has grown past 100 — nothing in
the design assumes a hard cap, and no scaling work is planned unless real
performance problems show up.

## Stack

- **Backend:** Node.js + Express. Deliberately thin — it exists only to serve
  the static frontend and persist the data file. No database, no build step.
- **Frontend:** A single static page using the [`family-chart`](https://github.com/donatso/family-chart)
  library (D3-based) for rendering the tree and for the add/edit-person form
  UI. No React/bundler needed at this scale.
- **Data file:** `data/family-data.json` — a pretty-printed JSON array of
  person records, directly in the shape `family-chart` expects:

  ```json
  {
    "id": "p1",
    "data": {
      "gender": "F",
      "first name": "Jane",
      "last name": "Doe",
      "birthday": "1950-04-02",
      "birthplace": "Springfield",
      "deathday": "",
      "deathplace": "",
      "notes": "Loved gardening, raised five kids on the family farm."
    },
    "rels": { "parents": ["p2","p3"], "spouses": ["p4"], "children": ["p5","p6"] }
  }
  ```

  Required: `id` (unique string), `data.gender` (`"M"` or `"F"`), `rels`
  (object, contents optional). Custom fields in `data` beyond gender
  (first/last name, birthday, deathday, birthplace, deathplace, notes) are
  free-form and specific to this app's `setFields()` configuration.

## Server responsibilities

Kept intentionally minimal:

- `GET /api/family` — reads `data/family-data.json` and returns it. If the
  file doesn't exist yet (first run), creates it as `[]` and returns that,
  so the app opens to a blank tree instead of erroring.
- `POST /api/family` — validates the request body is an array of objects
  each having `id` (string), `data` (object with `gender` of `"M"`/`"F"`),
  and `rels` (object). Rejects with a clear error message (surfaced in the
  UI) if validation fails — a malformed save cannot corrupt the file. On
  success, copies the current file to `data/family-data.json.bak` before
  overwriting it with the new payload.
- Serves the static frontend (HTML/CSS/JS) for everything else.

## Frontend behavior

- On load, `GET /api/family` and pass the result into `f3.createChart()`.
- Card display is restricted to name + birth–death years
  (`setCardDisplay([["first name","last name"],["birthday","deathday"]])`)
  to keep the chart visually clean.
- Clicking a card opens `family-chart`'s edit panel
  (`editTree().setFields([...])`) configured with: first name, last name,
  birthday, deathday, birthplace, deathplace, notes (multi-line). Gender is
  NOT included in this list — `family-chart` always renders its own gender
  radio control internally, and adding `'gender'` to `setFields()` creates a
  second, conflicting input that silently overrides the real control on
  submit. The same panel is used to add a linked parent/spouse/child.
- A visible **Save** button calls the edit tree's `exportData()` and
  `POST`s the result to `/api/family`. Nothing hits disk until Save is
  clicked, so edits can be tried and discarded by reloading.
- Visual style: classic top-down layout (spouses side-by-side joined by a
  short connector, children below), pan/zoom enabled (library default).
  Styling is overridden from the library's default theme to a neutral,
  light/dark-aware palette (muted card backgrounds, one accent color for
  the selected/focused person, muted connector lines) rather than using the
  library's out-of-the-box look.

## Hand-editing workflow

Because the data file is plain, pretty-printed JSON matching the app's own
format exactly, it can be edited directly in a text editor (server stopped
or not — the frontend re-fetches from `GET /api/family` on every page load,
so external edits are picked up on next open).

## Error handling

- Missing data file on first run → server creates `[]`, app shows an empty
  tree rather than erroring.
- `POST /api/family` payload failing shape validation (not an array;
  missing `id`/`data`/`rels`; `gender` not `"M"`/`"F"`) → request rejected,
  error message shown in the UI, existing file untouched.
- Every successful save keeps one rolling backup (`family-data.json.bak`)
  of the prior state.

## Testing

- Server round-trip: `POST` a payload, confirm `GET` returns the same data
  and that `.bak` now holds the previous version.
- Payload validation: malformed arrays (missing fields, wrong gender value,
  non-array body) are rejected with a 4xx and a descriptive message.
- Manual browser pass: add a couple and a child through the UI, reload to
  confirm persistence, hand-edit the notes field in a text editor, reload
  the app and confirm the hand-edited value renders.

## Out of scope (for this iteration)

- Photos per person.
- GEDCOM/spreadsheet import.
- Multi-user access, hosting, or sharing beyond the local machine.

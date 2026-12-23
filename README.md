# Family Tree

A local, editable family tree app. Runs on your machine only.

## Run it

```
npm install
npm start
```

Then open http://localhost:3000.

## Editing

- **In the browser:** click any person's card to add relatives or edit their
  details (name, birthday, deathday, birthplace, deathplace, notes). Click
  **Save** in the top bar to write your changes to `data/family-data.json`.
- **By hand:** `data/family-data.json` is plain, pretty-printed JSON. You can
  edit it directly in a text editor any time the server isn't actively
  writing to it; reload the page (or restart the server) to pick up your
  changes. Saving to the default `data/family-data.json` keeps one backup
  at `data/family-data.json.bak`; saves made after using **Open** or
  **Save As** to a different file do not get an automatic backup.

## Starting a new chart

Click **New** in the top bar to start a separate family chart from scratch.
It asks you to confirm (unsaved changes to the current chart are lost), then
shows the "first person" form; **Cancel** takes you back to the chart you
had. The new chart isn't written anywhere until you save it: the first
**Save** works like **Save As** and asks where to put the file, so your
existing `data/family-data.json` is never overwritten by a new chart.

## Opening and saving other files

In Chrome or Edge, **Open** lets you load any `.json` family-tree file from
anywhere on your disk — not just this project's `data/` folder — and
**Save** then writes back to that exact file. **Save As** lets you pick a
new file to start saving to instead. In browsers without this capability
(e.g. Firefox), **Open** still works as a normal file picker, but **Save**
afterward downloads a new copy each time rather than writing in place.

The opened/saved-to file is only remembered for the current page session —
reloading the page resets Save to target the default `data/family-data.json`
again. The File System Access API (used by Open and Save As in Chrome/Edge)
is only available when the app is reached at `http://localhost:3000`; from
another device on your network it isn't available and Chrome/Edge will use
the same fallback behavior as Firefox.

## Exporting a readable report

Click **Export Report** to download a standalone `family-tree-report.html`
file listing every person's details and relationships in plain language —
readable in any browser without this app running, and good for printing or
sharing. To get a PDF, open the downloaded file and use your browser's
Print dialog ("Save as PDF").

## Searching

Type into the search box in the top bar to highlight every card whose name
matches (case-insensitive, matches anywhere in the first or last name). The
chart doesn't pan or zoom to the match — if it's off-screen, pan/zoom
manually to find it. Clear the box to remove highlights.

## Tests

```
npm test
```

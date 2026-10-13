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

## Tests

```
npm test
```

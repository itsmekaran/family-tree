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

## Tests

```
npm test
```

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

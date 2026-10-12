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

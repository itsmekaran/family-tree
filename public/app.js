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
let openedViaFallback = false;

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
  chartCont.innerHTML = '';

  const f3Chart = f3.createChart('#FamilyChart', data);
  const f3Card = f3Chart.setCardHtml()
    .setCardDisplay([['first name', 'last name'], ['birthday', 'deathday']]);
  f3EditTree = f3Chart.editTree()
    .setFields(['first name', 'last name', 'birthday', 'deathday', 'birthplace', 'deathplace', { type: 'textarea', label: 'notes', id: 'notes' }])
    .setCardClickOpen(f3Card);
  f3Chart.updateTree({ initial: true });
}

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
    } else if (openedViaFallback) {
      triggerDownload(`${JSON.stringify(data, null, 2)}\n`, 'family-data.json', 'application/json');
      setStatus('Downloaded family-data.json', false);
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
      openedViaFallback = false;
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
      openedViaFallback = false;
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
saveAsBtn.addEventListener('click', handleSaveAs);
openBtn.addEventListener('click', openFile);

openFileInput.addEventListener('change', async () => {
  const file = openFileInput.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    loadParsedData(data);
    currentFileHandle = null;
    openedViaFallback = true;
    setStatus(`Opened ${file.name} (read-only — Save will create a new download)`, false);
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    openFileInput.value = '';
  }
});

loadData()
  .then((data) => {
    if (!Array.isArray(data) || data.length === 0) {
      bootstrapCont.hidden = false;
      chartCont.hidden = true;
    } else {
      initChart(data);
    }
  })
  .catch((err) => {
    setStatus(err.message, true);
  });

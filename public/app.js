const chartCont = document.querySelector('#FamilyChart');
const bootstrapCont = document.querySelector('#bootstrap');
const bootstrapForm = document.querySelector('#bootstrap-form');
const bootstrapTitle = document.querySelector('#bootstrap-title');
const bootstrapCancelBtn = document.querySelector('#bootstrap-cancel-btn');
const newBtn = document.querySelector('#new-btn');
const saveBtn = document.querySelector('#save-btn');
const openBtn = document.querySelector('#open-btn');
const saveAsBtn = document.querySelector('#save-as-btn');
const openFileInput = document.querySelector('#open-file-input');
const exportBtn = document.querySelector('#export-btn');
const searchInput = document.querySelector('#search-input');
const statusEl = document.querySelector('#status');

let f3EditTree = null;
let currentFileHandle = null;
let openedViaFallback = false;
// True while showing the bootstrap form after clicking New over an existing chart.
let creatingNewChart = false;
// True for a chart made with New that hasn't been saved anywhere yet; Save then
// acts like Save As so it never overwrites the default data/family-data.json.
let isUntitled = false;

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
  bootstrapCancelBtn.hidden = true;
  creatingNewChart = false;
  chartCont.hidden = false;
  chartCont.innerHTML = '';
  searchInput.value = '';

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
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function isValidGenderValue(value) {
  return value === 'M' || value === 'F';
}

// Keep in sync with validateFamilyData in server/dataStore.js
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
  try {
    await writable.write(`${JSON.stringify(data, null, 2)}\n`);
    await writable.close();
  } catch (err) {
    await writable.abort();
    throw err;
  }
}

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
  if (!f3EditTree) {
    setStatus('Nothing to export yet — create or open a tree first', true);
    return;
  }
  try {
    const html = buildReportHtml(f3EditTree.exportData());
    triggerDownload(html, 'family-tree-report.html', 'text/html');
    setStatus('Report downloaded', false);
  } catch (err) {
    setStatus(err.message, true);
  }
}

function clearSearchHighlights() {
  d3.selectAll('#FamilyChart .cards_view .card_cont').select('.card').classed('search-match', false);
}

function handleSearchInput() {
  clearSearchHighlights();
  const query = searchInput.value.trim().toLowerCase();
  if (!query || !f3EditTree) return;
  const data = f3EditTree.exportData();
  const matchedIds = new Set(
    data.filter((person) => personLabel(person).toLowerCase().includes(query)).map((person) => person.id)
  );
  if (matchedIds.size === 0) return;
  d3.selectAll('#FamilyChart .cards_view .card_cont').select('.card')
    .classed('search-match', (d) => matchedIds.has(d.data.id));
}

async function handleSave() {
  if (!f3EditTree) return;
  if (isUntitled) {
    await handleSaveAs();
    return;
  }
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
    if (f3EditTree && !window.confirm('Opening a file will discard any unsaved changes. Continue?')) {
      return;
    }
    if (window.showOpenFilePicker) {
      const [handle] = await window.showOpenFilePicker({
        types: [{ description: 'Family tree JSON', accept: { 'application/json': ['.json'] } }],
      });
      const file = await handle.getFile();
      const data = JSON.parse(await file.text());
      loadParsedData(data);
      currentFileHandle = handle;
      openedViaFallback = false;
      isUntitled = false;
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
  if (!f3EditTree) {
    setStatus('Nothing to save yet — create or open a tree first', true);
    return;
  }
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
      isUntitled = false;
      setStatus(`Saved to ${handle.name}`, false);
    } else {
      triggerDownload(`${JSON.stringify(data, null, 2)}\n`, 'family-data.json', 'application/json');
      openedViaFallback = true;
      isUntitled = false;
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
  if (creatingNewChart) {
    // Keep the new chart in memory only; the first Save asks where to put it.
    initChart([person]);
    currentFileHandle = null;
    openedViaFallback = false;
    isUntitled = true;
    setStatus('New chart — click Save to choose where to save it', false);
    return;
  }
  try {
    await saveData([person]);
    window.location.reload();
  } catch (err) {
    setStatus(err.message, true);
  }
});

function handleNew() {
  if (f3EditTree && !window.confirm('Starting a new family chart will discard any unsaved changes. Continue?')) {
    return;
  }
  bootstrapForm.reset();
  if (f3EditTree) {
    creatingNewChart = true;
    bootstrapTitle.textContent = 'Start a new family chart';
    bootstrapCancelBtn.hidden = false;
  }
  searchInput.value = '';
  clearSearchHighlights();
  chartCont.hidden = true;
  bootstrapCont.hidden = false;
  bootstrapForm.querySelector('input[name="first_name"]').focus();
}

function cancelNew() {
  creatingNewChart = false;
  bootstrapCancelBtn.hidden = true;
  bootstrapCont.hidden = true;
  chartCont.hidden = false;
  setStatus('', false);
}

newBtn.addEventListener('click', handleNew);
bootstrapCancelBtn.addEventListener('click', cancelNew);

saveBtn.addEventListener('click', handleSave);
saveAsBtn.addEventListener('click', handleSaveAs);
openBtn.addEventListener('click', openFile);
exportBtn.addEventListener('click', handleExportReport);
searchInput.addEventListener('input', handleSearchInput);

openFileInput.addEventListener('change', async () => {
  const file = openFileInput.files[0];
  if (!file) return;
  if (f3EditTree && !window.confirm('Opening a file will discard any unsaved changes. Continue?')) {
    openFileInput.value = '';
    return;
  }
  try {
    const data = JSON.parse(await file.text());
    loadParsedData(data);
    currentFileHandle = null;
    openedViaFallback = true;
    isUntitled = false;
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
      loadParsedData(data);
    }
  })
  .catch((err) => {
    setStatus(err.message, true);
  });

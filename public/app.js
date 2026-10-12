const chartCont = document.querySelector('#FamilyChart');
const bootstrapCont = document.querySelector('#bootstrap');
const bootstrapForm = document.querySelector('#bootstrap-form');
const saveBtn = document.querySelector('#save-btn');
const statusEl = document.querySelector('#status');

let f3EditTree = null;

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

  const f3Chart = f3.createChart('#FamilyChart', data);
  const f3Card = f3Chart.setCardHtml()
    .setCardDisplay([['first name', 'last name'], ['birthday', 'deathday']]);
  f3EditTree = f3Chart.editTree()
    .setFields(['first name', 'last name', 'birthday', 'deathday', 'birthplace', 'deathplace', { type: 'textarea', label: 'notes', id: 'notes' }])
    .setCardClickOpen(f3Card);
  f3Chart.updateTree({ initial: true });
}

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

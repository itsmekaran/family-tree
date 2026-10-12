const path = require('node:path');
const express = require('express');
const { createDataStore, validateFamilyData } = require('./dataStore');

function createApp(store) {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/family', (req, res) => {
    try {
      res.json(store.loadFamilyData());
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/family', (req, res) => {
    const validationError = validateFamilyData(req.body);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }
    try {
      store.saveFamilyData(req.body);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.use('/vendor/family-chart', express.static(
    path.join(__dirname, '..', 'node_modules', 'family-chart', 'dist')
  ));
  app.use('/vendor/d3', express.static(
    path.join(__dirname, '..', 'node_modules', 'd3', 'dist')
  ));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  return app;
}

if (require.main === module) {
  const dataFilePath = path.join(__dirname, '..', 'data', 'family-data.json');
  const store = createDataStore(dataFilePath);
  const app = createApp(store);
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(`Family tree app running at http://localhost:${port}`);
  });
}

module.exports = { createApp };

const fs = require('node:fs');
const path = require('node:path');

function isValidGender(value) {
  return value === 'M' || value === 'F';
}

// Keep in sync with validateFamilyDataClient in public/app.js
function validateFamilyData(payload) {
  if (!Array.isArray(payload)) {
    return 'Family data must be an array of person records.';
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
    if (!isValidGender(person.data.gender)) {
      return `Person at index ${index} has an invalid "data.gender" (must be "M" or "F").`;
    }
    if (typeof person.rels !== 'object' || person.rels === null) {
      return `Person at index ${index} is missing a "rels" object.`;
    }
  }
  return null;
}

function createDataStore(dataFilePath) {
  const backupFilePath = `${dataFilePath}.bak`;

  function loadFamilyData() {
    if (!fs.existsSync(dataFilePath)) {
      fs.mkdirSync(path.dirname(dataFilePath), { recursive: true });
      fs.writeFileSync(dataFilePath, '[]\n');
      return [];
    }
    return JSON.parse(fs.readFileSync(dataFilePath, 'utf8'));
  }

  function saveFamilyData(payload) {
    const error = validateFamilyData(payload);
    if (error) {
      throw new Error(error);
    }
    fs.mkdirSync(path.dirname(dataFilePath), { recursive: true });
    if (fs.existsSync(dataFilePath)) {
      fs.copyFileSync(dataFilePath, backupFilePath);
    }
    fs.writeFileSync(dataFilePath, `${JSON.stringify(payload, null, 2)}\n`);
  }

  return { loadFamilyData, saveFamilyData };
}

module.exports = { createDataStore, validateFamilyData };

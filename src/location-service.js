const { createIpmaClient } = require('./ipma-client');

async function addMonitoredLocation(localId, { store, client = createIpmaClient() }) {
  if (!Number.isSafeInteger(localId) || localId <= 0) {
    throw new TypeError('O identificador do local deve ser um inteiro positivo.');
  }
  const catalog = await client.getLocations();
  const location = catalog.find((item) => item.globalIdLocal === localId);
  if (!location) {
    const error = new Error('O local não existe no catálogo do IPMA.');
    error.code = 'UNKNOWN_IPMA_LOCATION';
    throw error;
  }
  return store.createLocation({ id: location.globalIdLocal, name: location.local });
}

module.exports = { addMonitoredLocation };

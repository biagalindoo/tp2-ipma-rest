const { loadPreview } = require('./import-preview');
const { createForecastStore, DEFAULT_DB_PATH } = require('./forecast-store');

const runningStores = new WeakSet();

async function importForecasts(options) {
  const { store } = options;
  if (runningStores.has(store)) {
    const error = new Error('Já existe uma importação em curso nesta ligação à base de dados.');
    error.code = 'IMPORT_IN_PROGRESS';
    throw error;
  }
  runningStores.add(store);
  try {
    return await performImport(options);
  } finally {
    runningStores.delete(store);
  }
}

async function performImport({ store, client, initialize = false }) {
  const startedAt = new Date().toISOString();
  const results = [];
  try {
    const savedLocations = store.listLocations();
    if (initialize && savedLocations.length > 0) {
      throw new Error('A base de dados já tem locais. Executa a importação sem --init.');
    }
    const localIds = initialize ? undefined
      : savedLocations.filter((location) => location.active === 1).map((location) => location.id);
    if (localIds?.length !== 0) {
      const locations = await loadPreview({ client, localIds });
      for (const location of locations) {
        // O estado pode ter mudado enquanto aguardávamos a resposta do IPMA.
        if (!initialize && !store.listLocations({ activeOnly: true })
          .some((saved) => saved.id === location.id)) continue;
        results.push({ name: location.name, count: store.saveForecasts(location) });
      }
    }
  } catch (error) {
    store.recordImport({ startedAt, locationCount: results.length,
      forecastCount: results.reduce((sum, item) => sum + item.count, 0),
      errorMessage: error.message.slice(0, 300) });
    throw error;
  }
  store.recordImport({ startedAt, locationCount: results.length,
    forecastCount: results.reduce((sum, item) => sum + item.count, 0) });
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--init')) {
    throw new TypeError('Usa npm run import:save ou npm run import:save -- --init.');
  }
  const filename = process.env.DB_PATH || DEFAULT_DB_PATH;
  const store = createForecastStore(filename);
  try {
    const results = await importForecasts({ store, initialize: args.includes('--init') });
    for (const result of results) {
      console.log(`${result.name}: ${result.count} previsões gravadas ou atualizadas.`);
    }
    if (results.length === 0) {
      console.log('Nenhum local ativo. Para a primeira carga numa base vazia, usa --init.');
    }
    console.log(`Base de dados: ${filename}`);
  } finally {
    store.close();
  }
}

module.exports = { importForecasts };

if (require.main === module) {
  main().catch((error) => {
    console.error(`Falha na importação: ${error.message}`);
    process.exitCode = 1;
  });
}

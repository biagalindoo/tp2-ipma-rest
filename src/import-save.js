const { loadPreview } = require('./import-preview');
const { createForecastStore, DEFAULT_DB_PATH } = require('./forecast-store');

async function importForecasts({ store, client, initialize = false }) {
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

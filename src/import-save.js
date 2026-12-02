const { loadPreview } = require('./import-preview');
const { createForecastStore, DEFAULT_DB_PATH } = require('./forecast-store');

async function main() {
  const locations = await loadPreview();
  const filename = process.env.DB_PATH || DEFAULT_DB_PATH;
  const store = createForecastStore(filename);
  try {
    for (const location of locations) {
      const count = store.saveForecasts(location);
      console.log(`${location.name}: ${count} previsões gravadas ou atualizadas.`);
    }
    console.log(`Base de dados: ${filename}`);
  } finally {
    store.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Falha na importação: ${error.message}`);
    process.exitCode = 1;
  });
}

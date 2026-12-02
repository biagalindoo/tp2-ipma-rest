const { createForecastStore, DEFAULT_DB_PATH } = require('./forecast-store');

const filename = process.env.DB_PATH || DEFAULT_DB_PATH;
let store;
try {
  store = createForecastStore(filename);
  const forecasts = store.listForecasts();
  console.log(`Base de dados: ${filename}`);
  console.log(`${forecasts.length} previsões guardadas.`);
  console.table(forecasts);
} catch (error) {
  console.error(`Falha na consulta: ${error.message}`);
  process.exitCode = 1;
} finally {
  store?.close();
}

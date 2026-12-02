const { createForecastStore, DEFAULT_DB_PATH } = require('./forecast-store');

let store;
try {
  store = createForecastStore(process.env.DB_PATH || DEFAULT_DB_PATH);
  const run = store.getLastImport();
  if (!run) {
    console.log('Ainda não há importações registadas.');
  } else {
    console.table([{
      inicio: run.startedAt,
      fim: run.finishedAt,
      resultado: run.status === 'success' ? 'sucesso' : 'falha',
      locais: run.locationCount,
      previsoes: run.forecastCount,
      erro: run.errorMessage || '-',
    }]);
  }
} catch (error) {
  console.error(`Falha na consulta da última importação: ${error.message}`);
  process.exitCode = 1;
} finally {
  store?.close();
}

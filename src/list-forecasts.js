const { createForecastStore, DEFAULT_DB_PATH } = require('./forecast-store');

const filename = process.env.DB_PATH || DEFAULT_DB_PATH;
let store;
try {
  const argument = process.argv[2];
  const localId = argument === undefined ? undefined : Number(argument);
  if (process.argv.length > 3 || (argument !== undefined
    && (!/^\d+$/.test(argument) || !Number.isSafeInteger(localId) || localId <= 0))) {
    throw new TypeError('Usa npm run db:list -- <identificador numérico do local>.');
  }
  store = createForecastStore(filename);
  const forecasts = store.listForecasts({ localId });
  console.log(`Base de dados: ${filename}`);
  if (localId !== undefined) console.log(`Filtro por local: ${localId}`);
  console.log(`${forecasts.length} previsões encontradas.`);
  console.table(forecasts);
} catch (error) {
  console.error(`Falha na consulta: ${error.message}`);
  process.exitCode = 1;
} finally {
  store?.close();
}

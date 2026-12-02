const { createForecastStore, DEFAULT_DB_PATH } = require('./forecast-store');

const filename = process.env.DB_PATH || DEFAULT_DB_PATH;
let store;
try {
  const argument = process.argv[2];
  const localId = argument === undefined ? undefined : Number(argument);
  const date = process.argv[3];
  if (process.argv.length > 4 || (argument !== undefined
    && (!/^\d+$/.test(argument) || !Number.isSafeInteger(localId) || localId <= 0))) {
    throw new TypeError('Usa npm run db:list -- <identificador numérico do local> [AAAA-MM-DD].');
  }
  if (date !== undefined) {
    const parsedDate = new Date(`${date}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsedDate.getTime())
      || parsedDate.toISOString().slice(0, 10) !== date) {
      throw new TypeError('Indica uma data válida no formato AAAA-MM-DD.');
    }
  }
  store = createForecastStore(filename);
  const forecasts = store.listForecasts({ localId, date });
  console.log(`Base de dados: ${filename}`);
  if (localId !== undefined) console.log(`Filtro por local: ${localId}`);
  if (date !== undefined) console.log(`Filtro por data: ${date}`);
  console.log(`${forecasts.length} previsões encontradas.`);
  console.table(forecasts);
} catch (error) {
  console.error(`Falha na consulta: ${error.message}`);
  process.exitCode = 1;
} finally {
  store?.close();
}

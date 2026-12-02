function startScheduler({ task, intervalMs = 3600000, onError = console.error }) {
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 1 || intervalMs > 2147483647) {
    throw new TypeError('O intervalo deve ser um inteiro entre 1 e 2147483647 milissegundos.');
  }
  let stopped = false;
  let timer;
  let current;

  function run() {
    current = Promise.resolve()
      .then(() => { if (!stopped) return task(); })
      .catch(onError)
      .finally(() => {
        if (!stopped) timer = setTimeout(run, intervalMs);
      });
  }
  run();

  return {
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await current;
    },
  };
}

module.exports = { startScheduler };

if (require.main === module) {
  const { importForecasts } = require('./import-save');
  const { createForecastStore, DEFAULT_DB_PATH } = require('./forecast-store');
  let store;
  try {
    const intervalMs = process.env.SYNC_INTERVAL_MS === undefined
      ? 3600000 : Number(process.env.SYNC_INTERVAL_MS);
    store = createForecastStore(process.env.DB_PATH || DEFAULT_DB_PATH);
    const scheduler = startScheduler({
      intervalMs,
      task: async () => {
        const results = await importForecasts({ store });
        console.log(`${new Date().toISOString()} - importação concluída: ${results.length} locais.`);
      },
      onError: (error) => console.error(`Falha na sincronização: ${error.message}`),
    });
    console.log(`Sincronização ativa. Intervalo após cada execução: ${intervalMs} ms. Ctrl+C para parar.`);
    let stopping = false;
    async function shutdown() {
      if (stopping) return;
      stopping = true;
      await scheduler.stop();
      store.close();
      console.log('Sincronização terminada.');
    }
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  } catch (error) {
    store?.close();
    console.error(`Não foi possível iniciar a sincronização: ${error.message}`);
    process.exitCode = 1;
  }
}

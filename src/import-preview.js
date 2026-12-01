const { createIpmaClient } = require('./ipma-client');

const DEFAULT_LOCAL_IDS = [1080500, 1110600, 1131200];

async function loadPreview({ client = createIpmaClient(), localIds = DEFAULT_LOCAL_IDS } = {}) {
  const catalog = await client.getLocations();
  const locations = localIds.map((id) => {
    const location = catalog.find((item) => item.globalIdLocal === id);
    if (!location) throw new Error(`O local ${id} não existe no catálogo do IPMA.`);
    return location;
  });

  const result = [];
  for (const location of locations) {
    const forecast = await client.getForecast(location.globalIdLocal);
    result.push({
      id: location.globalIdLocal,
      name: location.local,
      sourceUpdatedAt: forecast.dataUpdate,
      forecasts: forecast.data,
    });
  }
  return result;
}

if (require.main === module) {
  loadPreview().then((locations) => {
    console.log('Fonte: IPMA. Pré-visualização dos dados recebidos; sem armazenamento.');
    for (const location of locations) {
      console.log(`\n${location.name} (${location.id}) - atualização da fonte: ${location.sourceUpdatedAt}`);
      console.table(location.forecasts.map((forecast) => ({
        data: forecast.forecastDate,
        minima: forecast.tMin,
        maxima: forecast.tMax,
        probabilidadeChuva: forecast.precipitaProb,
      })));
    }
  }).catch((error) => {
    console.error(`Falha na consulta ao IPMA: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { loadPreview };

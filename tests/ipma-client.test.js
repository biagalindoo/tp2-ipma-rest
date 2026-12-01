const test = require('node:test');
const assert = require('node:assert/strict');
const { createIpmaClient } = require('../src/ipma-client');
const { loadPreview } = require('../src/import-preview');

const locations = [
  { globalIdLocal: 1080500, local: 'Faro' },
  { globalIdLocal: 1110600, local: 'Lisboa' },
  { globalIdLocal: 1131200, local: 'Porto' },
];
const forecast = { globalIdLocal: 1080500, dataUpdate: '2026-12-01T10:00:00',
  data: [{ forecastDate: '2026-12-01', tMin: '10', tMax: '18', precipitaProb: '20', idWeatherType: 2 }] };

test('consulta o catálogo pelo endereço público e envia um prazo de espera', async () => {
  const client = createIpmaClient({ fetchImpl: async (url, options) => {
    assert.equal(url.href, 'https://api.ipma.pt/open-data/distrits-islands.json');
    assert.equal(options.headers.Accept, 'application/json');
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json({ data: locations });
  } });
  assert.deepEqual(await client.getLocations(), locations);
});

test('consulta previsões do local pedido e conserva os valores da fonte', async () => {
  const client = createIpmaClient({ fetchImpl: async (url) => {
    assert.ok(url.pathname.endsWith('/1080500.json'));
    return Response.json(forecast);
  } });
  assert.deepEqual(await client.getForecast(1080500), forecast);
});

test('rejeita identificadores inválidos antes de enviar o pedido', async () => {
  const client = createIpmaClient({ fetchImpl: () => { throw new Error('Não deve enviar pedidos.'); } });
  for (const value of ['1080500', 0, -1, 1.5, NaN, undefined]) {
    await assert.rejects(client.getForecast(value), TypeError);
  }
});

test('reporta falha HTTP da fonte', async () => {
  const client = createIpmaClient({ fetchImpl: async () => new Response('', { status: 503 }) });
  await assert.rejects(client.getLocations(), /HTTP 503/);
});

test('reporta JSON inválido', async () => {
  const client = createIpmaClient({ fetchImpl: async () => new Response('<html>indisponível</html>') });
  await assert.rejects(client.getLocations(), /JSON válido/);
});

test('rejeita respostas vazias e estruturas inesperadas', async () => {
  for (const body of [null, {}, { data: [] }, { data: 'texto' }]) {
    const client = createIpmaClient({ fetchImpl: async () => Response.json(body) });
    await assert.rejects(client.getLocations(), /formato inesperado/);
  }
});

test('rejeita entradas inválidas no catálogo', async () => {
  const client = createIpmaClient({ fetchImpl: async () => Response.json({ data: [{}] }) });
  await assert.rejects(client.getLocations(), /locais inválidos/);
});

test('rejeita previsão que pertence a outro local', async () => {
  const client = createIpmaClient({ fetchImpl: async () => Response.json(forecast) });
  await assert.rejects(client.getForecast(1110600), /não corresponde/);
});

test('apresenta mensagem clara em caso de timeout', async () => {
  const client = createIpmaClient({ fetchImpl: async () => { throw new DOMException('timeout', 'TimeoutError'); } });
  await assert.rejects(client.getLocations(), /tempo limite/);
});

test('propaga a falha de ligação sem produzir dados fictícios', async () => {
  const client = createIpmaClient({ fetchImpl: async () => { throw new TypeError('fetch failed'); } });
  await assert.rejects(client.getLocations(), /fetch failed/);
});

test('seleciona os três locais e associa as previsões ao nome do catálogo', async () => {
  const calls = [];
  const client = {
    getLocations: async () => [...locations, { globalIdLocal: 1010500, local: 'Aveiro' }],
    getForecast: async (id) => { calls.push(id); return { ...forecast, globalIdLocal: id }; },
  };
  const result = await loadPreview({ client });
  assert.deepEqual(calls, [1080500, 1110600, 1131200]);
  assert.deepEqual(result.map((item) => item.name), ['Faro', 'Lisboa', 'Porto']);
  assert.equal(result[0].forecasts[0].minTemperature, 10);
  assert.equal(result[0].forecasts[0].temperatureRange, 8);
  assert.equal(result[0].forecasts[0].precipitationLevel, 'baixa');
});

test('não importa previsões se um local selecionado não está no catálogo', async () => {
  let forecastCalled = false;
  const client = { getLocations: async () => locations.slice(1),
    getForecast: async () => { forecastCalled = true; } };
  await assert.rejects(loadPreview({ client }), /não existe no catálogo/);
  assert.equal(forecastCalled, false);
});

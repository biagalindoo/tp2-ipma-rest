const test = require('node:test');
const assert = require('node:assert/strict');
const { createForecastStore } = require('../src/forecast-store');
const { importForecasts } = require('../src/import-save');

const locations = [{ globalIdLocal: 1080500, local: 'Faro' },
  { globalIdLocal: 1110600, local: 'Lisboa' }, { globalIdLocal: 1131200, local: 'Porto' }];
const raw = { forecastDate: '2026-12-02', tMin: '10', tMax: '20', precipitaProb: '30', idWeatherType: 2 };

function setup(t) {
  const store = createForecastStore(':memory:');
  t.after(() => store.close());
  const calls = [];
  const client = {
    getLocations: async () => { calls.push('catalog'); return locations; },
    getForecast: async (id) => {
      calls.push(id);
      return { globalIdLocal: id, dataUpdate: '2026-12-02T10:00:00', data: [raw] };
    },
  };
  return { store, client, calls };
}

test('a primeira carga é explícita e cria os três locais iniciais', async (t) => {
  const { store, client, calls } = setup(t);
  assert.deepEqual(await importForecasts({ store, client }), []);
  assert.deepEqual(calls, []);
  assert.equal((await importForecasts({ store, client, initialize: true })).length, 3);
  assert.equal(store.listForecasts().length, 3);
});

test('atualiza só os locais ativos e conserva previsões dos desativados', async (t) => {
  const { store, client, calls } = setup(t);
  await importForecasts({ store, client, initialize: true });
  store.setLocationActive(1080500, false);
  calls.length = 0;
  const before = store.listForecasts({ localId: 1080500 });
  const result = await importForecasts({ store, client });
  assert.deepEqual(result.map((item) => item.name), ['Lisboa', 'Porto']);
  assert.deepEqual(calls, ['catalog', 1110600, 1131200]);
  assert.deepEqual(store.listForecasts({ localId: 1080500 }), before);
});

test('sem locais ativos não faz pedidos à fonte', async (t) => {
  const { store, client, calls } = setup(t);
  await importForecasts({ store, client, initialize: true });
  for (const location of store.listLocations()) store.setLocationActive(location.id, false);
  calls.length = 0;
  assert.deepEqual(await importForecasts({ store, client }), []);
  assert.deepEqual(calls, []);
  assert.equal(store.listForecasts().length, 3);
});

test('não permite repetir a inicialização sobre locais existentes', async (t) => {
  const { store, client, calls } = setup(t);
  await importForecasts({ store, client, initialize: true });
  calls.length = 0;
  await assert.rejects(importForecasts({ store, client, initialize: true }), /já tem locais/);
  assert.deepEqual(calls, []);
});

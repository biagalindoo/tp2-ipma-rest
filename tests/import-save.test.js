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
  const run = store.getLastImport();
  assert.equal(run.status, 'success');
  assert.equal(run.locationCount, 3);
  assert.equal(run.forecastCount, 3);
  assert.equal(run.errorMessage, null);
  assert.ok(Number.isFinite(Date.parse(run.startedAt)));
  assert.ok(Date.parse(run.finishedAt) >= Date.parse(run.startedAt));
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

test('regista falhas da fonte e mantém as previsões anteriores', async (t) => {
  const { store, client } = setup(t);
  await importForecasts({ store, client, initialize: true });
  const previous = store.listForecasts();
  const successId = store.getLastImport().id;
  client.getLocations = async () => { throw new Error('Fonte indisponível.'); };
  await assert.rejects(importForecasts({ store, client }), /Fonte indisponível/);
  const run = store.getLastImport();
  assert.ok(run.id > successId);
  assert.equal(run.status, 'error');
  assert.equal(run.errorMessage, 'Fonte indisponível.');
  assert.equal(run.locationCount, 0);
  assert.equal(run.forecastCount, 0);
  assert.deepEqual(store.listForecasts(), previous);
});

test('recusa importações sobrepostas e permite nova execução depois de terminar', async (t) => {
  const { store, client } = setup(t);
  let release;
  const waiting = new Promise((resolve) => { release = resolve; });
  client.getLocations = async () => { await waiting; return locations; };
  const first = importForecasts({ store, client, initialize: true });
  try {
    await assert.rejects(importForecasts({ store, client }), { code: 'IMPORT_IN_PROGRESS' });
  } finally {
    release();
  }
  await first;
  assert.equal((await importForecasts({ store, client })).length, 3);
});

test('uma falha também liberta a ligação para tentar novamente', async (t) => {
  const { store, client } = setup(t);
  client.getLocations = async () => { throw new Error('Falha temporária.'); };
  await assert.rejects(importForecasts({ store, client, initialize: true }), /Falha temporária/);
  client.getLocations = async () => locations;
  assert.equal((await importForecasts({ store, client, initialize: true })).length, 3);
  assert.equal(store.getLastImport().status, 'success');
});

test('remover um local elimina só as suas previsões e a importação não o recria', async (t) => {
  const { store, client, calls } = setup(t);
  await importForecasts({ store, client, initialize: true });
  assert.equal(store.deleteLocation(1080500), true);
  assert.deepEqual(store.listForecasts({ localId: 1080500 }), []);
  assert.equal(store.listForecasts().length, 2);
  calls.length = 0;
  await importForecasts({ store, client });
  assert.deepEqual(calls, ['catalog', 1110600, 1131200]);
  assert.equal(store.listLocations().length, 2);
  for (const local of store.listLocations()) store.deleteLocation(local.id);
  calls.length = 0;
  assert.deepEqual(await importForecasts({ store, client }), []);
  assert.deepEqual(calls, []);
  assert.deepEqual(store.listLocations(), []);
});

test('uma importação já em curso não recria um local removido durante o pedido', async (t) => {
  const { store, client } = setup(t);
  await importForecasts({ store, client, initialize: true });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  client.getLocations = async () => { await gate; return locations; };
  const pending = importForecasts({ store, client });
  store.deleteLocation(1080500);
  release();
  assert.equal((await pending).length, 2);
  assert.deepEqual(store.listForecasts({ localId: 1080500 }), []);
  assert.equal(store.listLocations().length, 2);
});

test('remoção rejeita identificadores inválidos e indica local inexistente', (t) => {
  const { store } = setup(t);
  assert.equal(store.deleteLocation(1080500), false);
  for (const id of [0, -1, 1.5, '1080500', null]) {
    assert.throws(() => store.deleteLocation(id), TypeError);
  }
});

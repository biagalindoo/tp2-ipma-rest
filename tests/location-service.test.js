const test = require('node:test');
const assert = require('node:assert/strict');
const { createForecastStore } = require('../src/forecast-store');
const { addMonitoredLocation } = require('../src/location-service');

function setup(t) {
  const store = createForecastStore(':memory:');
  t.after(() => store.close());
  const client = { getLocations: async () => [{ globalIdLocal: 1080500, local: 'Faro' }] };
  return { store, client };
}

test('cria um local com o nome do catálogo e mantém a rejeição de duplicados', async (t) => {
  const options = setup(t);
  const created = await addMonitoredLocation(1080500, options);
  assert.equal(created.name, 'Faro');
  assert.equal(created.active, 1);
  assert.deepEqual(options.store.listForecasts(), []);
  await assert.rejects(addMonitoredLocation(1080500, options), { code: 'LOCATION_EXISTS' });
  assert.equal(options.store.listLocations().length, 1);
});

test('um identificador ausente no catálogo não cria um local', async (t) => {
  const options = setup(t);
  await assert.rejects(addMonitoredLocation(9999999, options), { code: 'UNKNOWN_IPMA_LOCATION' });
  assert.deepEqual(options.store.listLocations(), []);
});

test('identificadores inválidos são rejeitados sem consultar o IPMA', async (t) => {
  const options = setup(t);
  options.client.getLocations = async () => { throw new Error('Não deve contactar a fonte.'); };
  for (const id of [0, -1, 1.5, '1080500', null]) {
    await assert.rejects(addMonitoredLocation(id, options), TypeError);
  }
});

test('uma falha na fonte não cria dados locais', async (t) => {
  const options = setup(t);
  options.client.getLocations = async () => { throw new Error('Fonte indisponível.'); };
  await assert.rejects(addMonitoredLocation(1080500, options), /Fonte indisponível/);
  assert.deepEqual(options.store.listLocations(), []);
});

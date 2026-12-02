const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createIpmaClient } = require('../src/ipma-client');
const { createForecastStore } = require('../src/forecast-store');
const { addMonitoredLocation } = require('../src/location-service');
const { importForecasts } = require('../src/import-save');

test('ciclo de um novo local integra cliente IPMA, processamento, persistência e estados', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tp2-integration-'));
  const filename = path.join(directory, 'meteo.db');
  let store = createForecastStore(filename);
  t.after(() => {
    try { store?.close(); }
    finally { fs.rmSync(directory, { recursive: true, force: true }); }
  });
  const requests = [];
  let maximum = '20';
  const id = 1010500;
  const client = createIpmaClient({ fetchImpl: async (url) => {
    requests.push(url.pathname);
    if (url.pathname.endsWith('/distrits-islands.json')) {
      return Response.json({ data: [{ globalIdLocal: id, local: 'Aveiro' }] });
    }
    assert.ok(url.pathname.endsWith(`/${id}.json`), 'Só deve pedir o novo local.');
    return Response.json({ globalIdLocal: id, dataUpdate: '2026-12-02T10:00:00',
      data: [{ forecastDate: '2026-12-02', tMin: '10', tMax: maximum,
        precipitaProb: '50', idWeatherType: 2 }] });
  } });

  await addMonitoredLocation(id, { store, client });
  assert.deepEqual(await importForecasts({ store, client }), [{ name: 'Aveiro', count: 1 }]);
  const [saved] = store.listForecasts();
  assert.equal(saved.minTemperature, 10);
  assert.equal(saved.temperatureRange, 10);
  assert.equal(saved.precipitationLevel, 'moderada');

  store.close();
  store = null;
  store = createForecastStore(filename);
  assert.equal(store.getLocation(id).name, 'Aveiro');
  assert.deepEqual(store.listForecasts(), [saved]);
  assert.equal(store.getLastImport().status, 'success');

  store.setLocationActive(id, false);
  let previousRequests = requests.length;
  await importForecasts({ store, client });
  assert.equal(requests.length, previousRequests);
  assert.deepEqual(store.listForecasts(), [saved]);

  store.setLocationActive(id, true);
  maximum = '22';
  await importForecasts({ store, client });
  assert.equal(store.listForecasts().length, 1);
  assert.equal(store.listForecasts()[0].temperatureRange, 12);

  store.deleteLocation(id);
  previousRequests = requests.length;
  await importForecasts({ store, client });
  assert.equal(requests.length, previousRequests);
  assert.deepEqual(store.listLocations(), []);
  assert.deepEqual(store.listForecasts(), []);
});

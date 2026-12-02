const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createForecastStore } = require('../src/forecast-store');

const forecast = { date: '2026-12-02', minTemperature: 10, maxTemperature: 18,
  precipitationProbability: 30, weatherTypeId: 2,
  temperatureRange: 8, precipitationLevel: 'moderada' };
const location = { id: 1080500, name: 'Faro', sourceUpdatedAt: '2026-12-02T10:00:00',
  forecasts: [forecast] };

function memoryStore(t) {
  const store = createForecastStore(':memory:');
  t.after(() => store.close());
  return store;
}

test('cria um local ativo sem exigir previsões e permite importá-las depois', (t) => {
  const store = memoryStore(t);
  const created = store.createLocation({ id: location.id, name: location.name });
  assert.deepEqual(store.listLocations(), [created]);
  assert.equal(created.active, 1);
  assert.deepEqual(store.listForecasts(), []);
  store.saveForecasts(location);
  assert.equal(store.listLocations().length, 1);
  assert.equal(store.listForecasts().length, 1);
});

test('consulta um local específico, incluindo os seus detalhes e estado', (t) => {
  const store = memoryStore(t);
  store.createLocation({ id: location.id, name: location.name });
  store.createLocation({ id: 1110600, name: 'Lisboa' });
  store.updateLocationDetails(location.id, { notes: 'Local de teste' });
  store.setLocationActive(location.id, false);
  const saved = store.getLocation(location.id);
  assert.equal(saved.name, 'Faro');
  assert.equal(saved.notes, 'Local de teste');
  assert.equal(saved.active, 0);
  assert.equal(store.listLocations().length, 2);
});

test('consulta devolve null para local inexistente e rejeita identificadores inválidos', (t) => {
  const store = memoryStore(t);
  assert.equal(store.getLocation(1080500), null);
  for (const id of [0, -1, 1.5, '1080500', null]) {
    assert.throws(() => store.getLocation(id), TypeError);
  }
});

test('criar um local duplicado não altera os dados nem o reativa', (t) => {
  const store = memoryStore(t);
  store.createLocation({ id: location.id, name: location.name });
  store.setLocationActive(location.id, false);
  const before = store.listLocations();
  assert.throws(() => store.createLocation({ id: location.id, name: 'Outro nome' }),
    { code: 'LOCATION_EXISTS' });
  assert.deepEqual(store.listLocations(), before);
});

test('rejeita criação de locais com dados incompletos ou inválidos', (t) => {
  const store = memoryStore(t);
  for (const value of [{}, { id: 0, name: 'Faro' }, { id: '1080500', name: 'Faro' },
    { id: 1080500, name: '   ' }, { id: 1080500, name: null }]) {
    assert.throws(() => store.createLocation(value), TypeError);
  }
  assert.deepEqual(store.listLocations(), []);
});

test('edita apresentação e notas sem alterar a identidade ou as previsões', (t) => {
  const store = memoryStore(t);
  store.saveForecasts(location);
  const previous = store.listForecasts();
  assert.equal(store.updateLocationDetails(location.id, {
    displayName: 'Faro - centro', notes: "Estação d'exemplo",
  }), true);
  assert.deepEqual(store.listForecasts(), previous);
  store.saveForecasts(location);
  const [saved] = store.listLocations();
  assert.equal(saved.id, location.id);
  assert.equal(saved.name, 'Faro');
  assert.equal(saved.displayName, 'Faro - centro');
  assert.equal(saved.notes, "Estação d'exemplo");
  assert.equal(store.listForecasts().length, previous.length);
});

test('permite atualização parcial e limpeza dos campos opcionais', (t) => {
  const store = memoryStore(t);
  store.createLocation({ id: location.id, name: location.name });
  store.updateLocationDetails(location.id, { displayName: 'Centro', notes: 'Nota' });
  store.updateLocationDetails(location.id, { notes: '' });
  assert.equal(store.listLocations()[0].displayName, 'Centro');
  store.updateLocationDetails(location.id, { displayName: null });
  assert.equal(store.listLocations()[0].displayName, null);
  assert.equal(store.listLocations()[0].notes, '');
});

test('rejeita alterações inválidas sem modificar dados e indica local inexistente', (t) => {
  const store = memoryStore(t);
  store.createLocation({ id: location.id, name: location.name });
  const before = store.listLocations();
  for (const changes of [{}, null, { id: 1 }, { name: 'Outro' },
    { displayName: '  ' }, { notes: 12 }, { notes: 'válida', displayName: false }]) {
    assert.throws(() => store.updateLocationDetails(location.id, changes), TypeError);
  }
  assert.deepEqual(store.listLocations(), before);
  assert.equal(store.updateLocationDetails(9999999, { notes: 'Não existe' }), false);
});

test('guarda previsões processadas com origem e data da importação', (t) => {
  const store = memoryStore(t);
  assert.equal(store.saveForecasts(location), 1);
  const [saved] = store.listForecasts();
  assert.equal(saved.localName, 'Faro');
  assert.equal(saved.temperatureRange, 8);
  assert.equal(saved.precipitationLevel, 'moderada');
  assert.equal(saved.source, 'IPMA');
  assert.equal(saved.sourceUpdatedAt, location.sourceUpdatedAt);
  assert.ok(Number.isFinite(Date.parse(saved.importedAt)));
});

test('reimportar o mesmo local e data atualiza os valores sem duplicar', (t) => {
  const store = memoryStore(t);
  store.saveForecasts(location);
  store.saveForecasts({ ...location, forecasts: [{ ...forecast, maxTemperature: 22 }] });
  assert.equal(store.listLocations().length, 1);
  const rows = store.listForecasts();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].maxTemperature, 22);
  assert.equal(rows[0].temperatureRange, 12);
});

test('consulta por local e data usando parâmetros, incluindo texto hostil', (t) => {
  const store = memoryStore(t);
  store.saveForecasts({ ...location, forecasts: [forecast, { ...forecast, date: '2026-12-03' }] });
  store.saveForecasts({ ...location, id: 1110600, name: 'Lisboa' });
  assert.equal(store.listForecasts({ localId: 1080500 }).length, 2);
  assert.equal(store.listForecasts({ date: '2026-12-02' }).length, 2);
  assert.equal(store.listForecasts({ localId: 1080500, date: '2026-12-02' }).length, 1);
  assert.equal(store.listForecasts({ date: "2026-12-02' OR 1=1 --" }).length, 0);
  assert.equal(store.listForecasts().length, 3);
});

test('uma falha num registo desfaz também as alterações anteriores do local', (t) => {
  const store = memoryStore(t);
  store.saveForecasts(location);
  const before = store.listForecasts();
  assert.throws(() => store.saveForecasts({ ...location, name: 'Nome alterado',
    forecasts: [{ ...forecast, maxTemperature: 30 },
      { ...forecast, date: '2026-12-03', precipitationProbability: 101 }] }), RangeError);
  assert.deepEqual(store.listForecasts(), before);
  assert.equal(store.listLocations()[0].name, 'Faro');
});

test('não deixa um local parcialmente criado quando a previsão é inválida', (t) => {
  const store = memoryStore(t);
  assert.throws(() => store.saveForecasts({ ...location,
    forecasts: [{ ...forecast, date: '2026-02-30' }] }), TypeError);
  assert.deepEqual(store.listLocations(), []);
  assert.deepEqual(store.listForecasts(), []);
});

test('rejeita locais ou listas incompletas sem alterar a base de dados', (t) => {
  const store = memoryStore(t);
  for (const value of [null, { ...location, id: 0 }, { ...location, name: '' },
    { ...location, sourceUpdatedAt: '' }, { ...location, forecasts: [] }]) {
    assert.throws(() => store.saveForecasts(value), TypeError);
  }
  assert.equal(store.listLocations().length, 0);
});

test('os dados persistem depois de fechar e reabrir o ficheiro SQLite', (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tp2-store-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const filename = path.join(directory, 'subpasta/meteo.db');
  const first = createForecastStore(filename);
  try { first.saveForecasts(location); } finally { first.close(); }
  const reopened = createForecastStore(filename);
  try {
    assert.equal(reopened.listLocations()[0].name, 'Faro');
    assert.equal(reopened.listForecasts()[0].minTemperature, 10);
  } finally { reopened.close(); }
});

test('desativar e reativar um local conserva as previsões', (t) => {
  const store = memoryStore(t);
  store.saveForecasts(location);
  store.saveForecasts({ ...location, id: 1110600, name: 'Lisboa' });
  assert.equal(store.setLocationActive(1080500, false), true);
  assert.deepEqual(store.listLocations({ activeOnly: true }).map(row => row.id), [1110600]);
  assert.equal(store.listLocations().length, 2);
  assert.equal(store.listForecasts({ localId: 1080500 }).length, 1);
  assert.equal(store.setLocationActive(1080500, true), true);
  assert.equal(store.listLocations({ activeOnly: true }).length, 2);
});

test('gravar novas previsões não reativa um local desativado', (t) => {
  const store = memoryStore(t);
  store.saveForecasts(location);
  store.setLocationActive(location.id, false);
  store.saveForecasts({ ...location, forecasts: [{ ...forecast, maxTemperature: 20 }] });
  assert.equal(store.listLocations()[0].active, 0);
  assert.equal(store.listForecasts()[0].maxTemperature, 20);
});

test('alterar estado rejeita argumentos inválidos e indica local inexistente', (t) => {
  const store = memoryStore(t);
  assert.equal(store.setLocationActive(1080500, false), false);
  assert.throws(() => store.setLocationActive(0, true), TypeError);
  assert.throws(() => store.setLocationActive(1080500, 'false'), TypeError);
});

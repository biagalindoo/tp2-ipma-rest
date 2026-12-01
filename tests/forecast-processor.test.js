const test = require('node:test');
const assert = require('node:assert/strict');
const { processForecast } = require('../src/forecast-processor');

const sample = { forecastDate: '2026-12-01', tMin: '9.4', tMax: '18.7',
  precipitaProb: '20', idWeatherType: 2 };

test('converte os dados e calcula os campos derivados sem alterar a fonte', () => {
  const raw = { ...sample };
  assert.deepEqual(processForecast(raw), {
    date: '2026-12-01', minTemperature: 9.4, maxTemperature: 18.7,
    precipitationProbability: 20, weatherTypeId: 2,
    temperatureRange: 9.3, precipitationLevel: 'baixa',
  });
  assert.deepEqual(raw, sample);
});

test('aceita valores numéricos, zero e temperaturas negativas', () => {
  const result = processForecast({ ...sample, tMin: -5, tMax: 0, precipitaProb: 0 });
  assert.equal(result.temperatureRange, 5);
  assert.equal(result.precipitationProbability, 0);
});

test('classifica corretamente os limites de precipitação', () => {
  for (const [value, expected] of [[0, 'baixa'], [29.99, 'baixa'], [30, 'moderada'],
    [69.99, 'moderada'], [70, 'elevada'], [100, 'elevada']]) {
    assert.equal(processForecast({ ...sample, precipitaProb: value }).precipitationLevel, expected);
  }
});

test('rejeita números em falta, vazios, malformados ou não finitos', () => {
  for (const field of ['tMin', 'tMax', 'precipitaProb', 'idWeatherType']) {
    for (const value of [undefined, null, '', '  ', '2abc', '0x10', true, [], {}, NaN, Infinity, 'Infinity']) {
      assert.throws(() => processForecast({ ...sample, [field]: value }), TypeError);
    }
  }
});

test('rejeita datas impossíveis ou num formato diferente', () => {
  for (const value of ['2026-02-29', '2026-04-31', '2026-13-01', '01/12/2026', '', null]) {
    assert.throws(() => processForecast({ ...sample, forecastDate: value }), TypeError);
  }
  assert.equal(processForecast({ ...sample, forecastDate: '2028-02-29' }).date, '2028-02-29');
});

test('rejeita temperaturas invertidas e admite mínima igual à máxima', () => {
  assert.throws(() => processForecast({ ...sample, tMin: 20, tMax: 10 }), RangeError);
  assert.equal(processForecast({ ...sample, tMin: 10, tMax: 10 }).temperatureRange, 0);
});

test('rejeita probabilidades fora do intervalo permitido', () => {
  for (const value of [-0.01, 100.01]) {
    assert.throws(() => processForecast({ ...sample, precipitaProb: value }), RangeError);
  }
});

test('rejeita códigos do tempo negativos ou fracionários', () => {
  for (const value of [-1, 1.5]) {
    assert.throws(() => processForecast({ ...sample, idWeatherType: value }), RangeError);
  }
});

test('rejeita entradas que não são previsões e amplitudes não finitas', () => {
  for (const value of [null, undefined, [], 'texto']) {
    assert.throws(() => processForecast(value), TypeError);
  }
  assert.throws(() => processForecast({ ...sample, tMin: -1e308, tMax: 1e308 }), RangeError);
});

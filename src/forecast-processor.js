function toNumber(value, field) {
  const numericText = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  if (typeof value !== 'number'
    && (typeof value !== 'string' || !numericText.test(value.trim()))) {
    throw new TypeError(`O campo ${field} deve ser numérico.`);
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new TypeError(`O campo ${field} deve ser finito.`);
  }
  return number;
}

function validateDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError('A data da previsão deve usar o formato AAAA-MM-DD.');
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new TypeError('A data da previsão não existe no calendário.');
  }
  return value;
}

function processForecast(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new TypeError('A previsão deve ser um objeto.');
  }
  const date = validateDate(raw.forecastDate);
  const minTemperature = toNumber(raw.tMin, 'tMin');
  const maxTemperature = toNumber(raw.tMax, 'tMax');
  const precipitationProbability = toNumber(raw.precipitaProb, 'precipitaProb');
  const weatherTypeId = toNumber(raw.idWeatherType, 'idWeatherType');

  if (minTemperature > maxTemperature) {
    throw new RangeError('A temperatura mínima não pode exceder a máxima.');
  }
  if (precipitationProbability < 0 || precipitationProbability > 100) {
    throw new RangeError('A probabilidade de precipitação deve estar entre 0 e 100.');
  }
  if (!Number.isSafeInteger(weatherTypeId) || weatherTypeId < 0) {
    throw new RangeError('O código do tempo deve ser um inteiro não negativo.');
  }
  const difference = maxTemperature - minTemperature;
  if (!Number.isFinite(difference)) {
    throw new RangeError('A amplitude térmica excede o intervalo numérico suportado.');
  }

  return {
    date,
    minTemperature,
    maxTemperature,
    precipitationProbability,
    weatherTypeId,
    temperatureRange: Number(difference.toFixed(2)),
    precipitationLevel: precipitationProbability < 30 ? 'baixa'
      : precipitationProbability < 70 ? 'moderada' : 'elevada',
  };
}

module.exports = { processForecast };

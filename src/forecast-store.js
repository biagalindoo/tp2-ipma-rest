const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const { processForecast } = require('./forecast-processor');

const DEFAULT_DB_PATH = path.join(__dirname, '../data/meteo.db');

function createForecastStore(filename = DEFAULT_DB_PATH) {
  if (filename !== ':memory:') fs.mkdirSync(path.dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS locations (
      id INTEGER PRIMARY KEY CHECK (id > 0),
      name TEXT NOT NULL,
      display_name TEXT,
      notes TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS forecasts (
      local_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      min_temperature REAL NOT NULL,
      max_temperature REAL NOT NULL CHECK (max_temperature >= min_temperature),
      precipitation_probability REAL NOT NULL CHECK (precipitation_probability BETWEEN 0 AND 100),
      weather_type_id INTEGER NOT NULL CHECK (weather_type_id >= 0),
      temperature_range REAL NOT NULL CHECK (temperature_range >= 0),
      precipitation_level TEXT NOT NULL CHECK (precipitation_level IN ('baixa', 'moderada', 'elevada')),
      source_updated_at TEXT NOT NULL,
      imported_at TEXT NOT NULL,
      PRIMARY KEY (local_id, date)
    );
    CREATE INDEX IF NOT EXISTS forecasts_date ON forecasts(date);
    CREATE TABLE IF NOT EXISTS import_runs (
      id INTEGER PRIMARY KEY,
      started_at TEXT NOT NULL,
      finished_at TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('success', 'error')),
      location_count INTEGER NOT NULL CHECK (location_count >= 0),
      forecast_count INTEGER NOT NULL CHECK (forecast_count >= 0),
      error_message TEXT
    );
  `);

  const saveLocation = db.prepare(`
    INSERT INTO locations (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at
  `);
  const saveForecast = db.prepare(`
    INSERT INTO forecasts VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(local_id, date) DO UPDATE SET
      min_temperature = excluded.min_temperature,
      max_temperature = excluded.max_temperature,
      precipitation_probability = excluded.precipitation_probability,
      weather_type_id = excluded.weather_type_id,
      temperature_range = excluded.temperature_range,
      precipitation_level = excluded.precipitation_level,
      source_updated_at = excluded.source_updated_at,
      imported_at = excluded.imported_at
  `);

  function saveForecasts(location) {
    if (!Number.isSafeInteger(location?.id) || location.id <= 0
      || typeof location.name !== 'string' || !location.name.trim()
      || typeof location.sourceUpdatedAt !== 'string' || !location.sourceUpdatedAt.trim()
      || !Array.isArray(location.forecasts) || location.forecasts.length === 0) {
      throw new TypeError('O local, a atualização da fonte e as previsões são obrigatórios.');
    }

    const importedAt = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      saveLocation.run(location.id, location.name, importedAt, importedAt);
      for (const forecast of location.forecasts) {
        // Revalidar e recalcular protege a base de dados de outros chamadores.
        const valid = processForecast({
          forecastDate: forecast?.date,
          tMin: forecast?.minTemperature,
          tMax: forecast?.maxTemperature,
          precipitaProb: forecast?.precipitationProbability,
          idWeatherType: forecast?.weatherTypeId,
        });
        saveForecast.run(location.id, valid.date, valid.minTemperature,
          valid.maxTemperature, valid.precipitationProbability, valid.weatherTypeId,
          valid.temperatureRange, valid.precipitationLevel, location.sourceUpdatedAt, importedAt);
      }
      db.exec('COMMIT');
      return location.forecasts.length;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function createLocation({ id, name } = {}) {
    if (!Number.isSafeInteger(id) || id <= 0 || typeof name !== 'string' || !name.trim()) {
      throw new TypeError('O local deve ter um identificador positivo e um nome.');
    }
    const now = new Date().toISOString();
    const result = db.prepare(`INSERT INTO locations (id, name, created_at, updated_at)
      VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`).run(id, name.trim(), now, now);
    if (result.changes === 0) {
      const error = new Error('Este local já é monitorizado.');
      error.code = 'LOCATION_EXISTS';
      throw error;
    }
    return { id, name: name.trim(), displayName: null, notes: '', active: 1,
      createdAt: now, updatedAt: now };
  }

  function updateLocationDetails(localId, changes) {
    const columns = { displayName: 'display_name', notes: 'notes' };
    const keys = changes && typeof changes === 'object' && !Array.isArray(changes)
      ? Object.keys(changes) : [];
    if (!Number.isSafeInteger(localId) || localId <= 0 || keys.length === 0
      || keys.some((key) => !Object.hasOwn(columns, key))) {
      throw new TypeError('Indica um local válido e alterações de displayName ou notes.');
    }
    const values = keys.map((key) => {
      const value = changes[key];
      if (key === 'displayName' && value === null) return null;
      if (typeof value !== 'string' || (key === 'displayName' && !value.trim())) {
        throw new TypeError('O nome de apresentação deve ser texto não vazio ou null; as notas devem ser texto.');
      }
      return key === 'displayName' ? value.trim() : value;
    });
    const fields = keys.map((key) => `${columns[key]} = ?`).join(', ');
    const result = db.prepare(`UPDATE locations SET ${fields}, updated_at = ? WHERE id = ?`)
      .run(...values, new Date().toISOString(), localId);
    return result.changes === 1;
  }

  function deleteLocation(localId) {
    if (!Number.isSafeInteger(localId) || localId <= 0) {
      throw new TypeError('O identificador do local deve ser um inteiro positivo.');
    }
    return db.prepare('DELETE FROM locations WHERE id = ?').run(localId).changes === 1;
  }

  function setLocationActive(localId, active) {
    if (!Number.isSafeInteger(localId) || localId <= 0 || typeof active !== 'boolean') {
      throw new TypeError('Indica um identificador positivo e um estado booleano.');
    }
    const result = db.prepare('UPDATE locations SET active = ?, updated_at = ? WHERE id = ?')
      .run(active ? 1 : 0, new Date().toISOString(), localId);
    return result.changes === 1;
  }

  function getLocation(localId) {
    if (!Number.isSafeInteger(localId) || localId <= 0) {
      throw new TypeError('O identificador do local deve ser um inteiro positivo.');
    }
    const row = db.prepare(`SELECT id, name, display_name AS displayName, notes, active,
      created_at AS createdAt, updated_at AS updatedAt FROM locations WHERE id = ?`).get(localId);
    return row ? { ...row } : null;
  }

  function listLocations({ activeOnly = false } = {}) {
    return db.prepare(`SELECT id, name, display_name AS displayName, notes, active,
      created_at AS createdAt, updated_at AS updatedAt FROM locations
      WHERE (? = 0 OR active = 1) ORDER BY name`)
      .all(activeOnly ? 1 : 0).map((row) => ({ ...row }));
  }

  function listForecasts({ localId, date } = {}) {
    const conditions = [];
    const params = [];
    if (localId !== undefined) { conditions.push('f.local_id = ?'); params.push(localId); }
    if (date !== undefined) { conditions.push('f.date = ?'); params.push(date); }
    return db.prepare(`SELECT f.local_id AS localId, l.name AS localName, f.date,
      f.min_temperature AS minTemperature, f.max_temperature AS maxTemperature,
      f.precipitation_probability AS precipitationProbability,
      f.weather_type_id AS weatherTypeId, f.temperature_range AS temperatureRange,
      f.precipitation_level AS precipitationLevel,
      f.source_updated_at AS sourceUpdatedAt, f.imported_at AS importedAt,
      'IPMA' AS source
      FROM forecasts f JOIN locations l ON l.id = f.local_id
      ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
      ORDER BY f.date, f.local_id`).all(...params).map((row) => ({ ...row }));
  }

  function recordImport({ startedAt, locationCount, forecastCount, errorMessage = null }) {
    db.prepare(`INSERT INTO import_runs
      (started_at, finished_at, status, location_count, forecast_count, error_message)
      VALUES (?, ?, ?, ?, ?, ?)`).run(startedAt, new Date().toISOString(),
      errorMessage === null ? 'success' : 'error', locationCount, forecastCount, errorMessage);
  }

  function getLastImport() {
    const row = db.prepare(`SELECT id, started_at AS startedAt, finished_at AS finishedAt,
      status, location_count AS locationCount, forecast_count AS forecastCount,
      error_message AS errorMessage FROM import_runs ORDER BY id DESC LIMIT 1`).get();
    return row ? { ...row } : null;
  }

  return { saveForecasts, createLocation, updateLocationDetails, deleteLocation,
    setLocationActive, getLocation, listLocations, listForecasts,
    recordImport, getLastImport, close: () => db.close() };
}

module.exports = { createForecastStore, DEFAULT_DB_PATH };

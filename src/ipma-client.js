const BASE_URL = 'https://api.ipma.pt/open-data/';

function createIpmaClient({ fetchImpl = globalThis.fetch, timeoutMs = 10000 } = {}) {
  async function getJson(resource) {
    try {
      const response = await fetchImpl(new URL(resource, BASE_URL), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new Error(`O IPMA respondeu com HTTP ${response.status}.`);

      const body = await response.json();
      if (!body || !Array.isArray(body.data) || body.data.length === 0) {
        throw new Error('O IPMA devolveu dados vazios ou num formato inesperado.');
      }
      return body;
    } catch (error) {
      if (error.name === 'TimeoutError' || error.name === 'AbortError') {
        throw new Error('O pedido ao IPMA excedeu o tempo limite.', { cause: error });
      }
      if (error instanceof SyntaxError) {
        throw new Error('O IPMA não devolveu JSON válido.', { cause: error });
      }
      throw error;
    }
  }

  async function getLocations() {
    const body = await getJson('distrits-islands.json');
    if (!body.data.every((location) => Number.isSafeInteger(location?.globalIdLocal)
      && typeof location.local === 'string' && location.local.trim())) {
      throw new Error('O catálogo do IPMA contém locais inválidos.');
    }
    return body.data;
  }

  async function getForecast(localId) {
    if (!Number.isSafeInteger(localId) || localId <= 0) {
      throw new TypeError('O identificador do local deve ser um inteiro positivo.');
    }
    const body = await getJson(`forecast/meteorology/cities/daily/${localId}.json`);
    if (body.globalIdLocal !== localId) {
      throw new Error('A previsão recebida não corresponde ao local pedido.');
    }
    return body;
  }

  return { getLocations, getForecast };
}

module.exports = { createIpmaClient };

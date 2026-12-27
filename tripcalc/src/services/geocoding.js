const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

export async function geocodeAddress(query, { signal } = {}) {
  const address = String(query ?? '').trim();
  if (!address) throw new Error('Digite uma cidade ou endereço para pesquisar.');
  const url = new URL(NOMINATIM_URL);
  url.search = new URLSearchParams({ q: address, format: 'jsonv2', limit: '1', countrycodes: 'br' });
  let response;
  try { response = await fetch(url, { signal, headers: { Accept: 'application/json' } }); }
  catch (error) { if (error.name === 'AbortError') throw error; throw new Error('Não foi possível conectar ao serviço de endereços.'); }
  if (!response.ok) throw new Error('O serviço de endereços está indisponível no momento.');
  const results = await response.json();
  if (!results.length) throw new Error('Nenhum endereço encontrado. Tente incluir cidade e estado.');
  const result = results[0];
  const lat = Number(result.lat);
  const lon = Number(result.lon);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new Error('O serviço de endereços retornou coordenadas inválidas.');
  }
  return { lat, lon, label: result.display_name };
}

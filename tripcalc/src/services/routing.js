const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving';

export async function getRoadRoute(points, { signal } = {}) {
  if (points.length < 2 || points.some((point) => !Number.isFinite(point?.lat) || !Number.isFinite(point?.lon))) {
    throw new Error('Pesquise a origem, o destino e todas as paradas antes de calcular a rota.');
  }
  const coordinates = points.map(({ lon, lat }) => `${lon},${lat}`).join(';');
  let response;
  try { response = await fetch(`${OSRM_URL}/${coordinates}?overview=full&geometries=geojson&steps=false`, { signal }); }
  catch (error) { if (error.name === 'AbortError') throw error; throw new Error('Falha de conexão ao calcular a rota. Você pode usar a distância manual.'); }
  if (!response.ok) throw new Error('O serviço de rotas está indisponível. Você pode usar a distância manual.');
  const data = await response.json();
  const route = data.routes?.[0];
  if (!route || !Number.isFinite(route.distance) || !Number.isFinite(route.duration)) {
    throw new Error('Não foi possível encontrar uma rota rodoviária. Confira os pontos ou informe a distância manual.');
  }
  const geometryCoordinates = route.geometry?.coordinates;
  const validGeometry = route.geometry?.type === 'LineString'
    && Array.isArray(geometryCoordinates)
    && geometryCoordinates.length >= 2
    && geometryCoordinates.every(([lon, lat]) => Number.isFinite(lon) && lon >= -180 && lon <= 180 && Number.isFinite(lat) && lat >= -90 && lat <= 90);
  if (!validGeometry || route.legs?.length !== points.length - 1) {
    throw new Error('O serviço retornou uma rota incompleta. Tente calcular novamente.');
  }
  return { distanceKm: route.distance / 1000, durationSeconds: route.duration, geometry: route.geometry };
}

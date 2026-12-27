import L from 'leaflet';

const pinIcon = (tone) => L.divIcon({ className: 'trip-pin-wrap', html: `<span class="trip-pin ${tone}"></span>`, iconSize: [18, 18], iconAnchor: [9, 9] });

export function createTripMap(element) {
  if (!element) throw new Error('O contêiner do mapa não foi encontrado.');
  if (element.clientWidth === 0 || element.clientHeight === 0) {
    throw new Error('O contêiner do mapa precisa ter largura e altura antes da inicialização.');
  }
  const map = L.map(element, { scrollWheelZoom: false, zoomControl: true }).setView([-14.2, -51.9], 4);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  }).addTo(map);
  const pins = L.layerGroup().addTo(map);
  let routeLine = null;
  let resizeFrame = 0;
  const redraw = () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => map.invalidateSize({ pan: false }));
  };
  const observer = new ResizeObserver(redraw);
  observer.observe(element);
  window.addEventListener('orientationchange', redraw);

  function updatePoints(points) {
    pins.clearLayers();
    const located = points.map((point, index) => ({ point, index })).filter(({ point }) => isValidLocation(point?.location));
    located.forEach(({ point, index }) => {
      const tone = index === 0 ? 'start' : index === points.length - 1 ? 'finish' : 'stop';
      const name = index === 0 ? 'Origem' : index === points.length - 1 ? 'Destino' : `Parada ${index}`;
      L.marker([point.location.lat, point.location.lon], { icon: pinIcon(tone) }).bindPopup(`<strong>${name}</strong><br>${escapeHtml(point.address || point.location.label)}`).addTo(pins);
    });
    if (located.length) {
      const bounds = L.latLngBounds(located.map(({ point }) => [point.location.lat, point.location.lon]));
      if (located.length === 1 || bounds.getNorthEast().equals(bounds.getSouthWest())) {
        map.setView(bounds.getCenter(), 11);
      } else if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
      }
    }
    redraw();
  }
  function updateRoute(geometry) {
    if (routeLine) map.removeLayer(routeLine);
    routeLine = null;
    if (isValidRouteGeometry(geometry)) {
      routeLine = L.geoJSON(geometry, { style: { color: '#8ce06b', weight: 5, opacity: 0.92, lineCap: 'round' } }).addTo(map);
      const bounds = routeLine.getBounds();
      pins.eachLayer((pin) => bounds.extend(pin.getLatLng()));
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 13 });
    }
    redraw();
  }
  return { updatePoints, updateRoute, destroy() { observer.disconnect(); window.removeEventListener('orientationchange', redraw); cancelAnimationFrame(resizeFrame); map.remove(); } };
}

function isValidLocation(location) {
  return Number.isFinite(location?.lat) && location.lat >= -90 && location.lat <= 90
    && Number.isFinite(location?.lon) && location.lon >= -180 && location.lon <= 180;
}

function isValidRouteGeometry(geometry) {
  return geometry?.type === 'LineString'
    && Array.isArray(geometry.coordinates)
    && geometry.coordinates.length >= 2
    && geometry.coordinates.every((coordinate) => Array.isArray(coordinate)
      && Number.isFinite(coordinate[0]) && coordinate[0] >= -180 && coordinate[0] <= 180
      && Number.isFinite(coordinate[1]) && coordinate[1] >= -90 && coordinate[1] <= 90);
}

function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }

import L from 'leaflet';

const pinIcon = (tone) => L.divIcon({ className: 'trip-pin-wrap', html: `<span class="trip-pin ${tone}"></span>`, iconSize: [18, 18], iconAnchor: [9, 9] });

export function createTripMap(element) {
  const map = L.map(element, { scrollWheelZoom: false, zoomControl: true }).setView([-14.2, -51.9], 4);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  }).addTo(map);
  let pins = L.layerGroup().addTo(map);
  let routeLine = null;
  const redraw = () => requestAnimationFrame(() => map.invalidateSize());
  const observer = new ResizeObserver(redraw);
  observer.observe(element);
  window.addEventListener('orientationchange', redraw);

  function update(points, geometry) {
    pins.clearLayers();
    if (routeLine) map.removeLayer(routeLine);
    const located = points.filter((point) => point?.location);
    located.forEach((point, index) => {
      const tone = index === 0 ? 'start' : index === located.length - 1 ? 'finish' : 'stop';
      L.marker([point.location.lat, point.location.lon], { icon: pinIcon(tone) }).bindPopup(`<strong>${index === 0 ? 'Origem' : index === located.length - 1 ? 'Destino' : `Parada ${index}`}</strong><br>${escapeHtml(point.address || point.location.label)}`).addTo(pins);
    });
    if (geometry?.coordinates?.length) {
      routeLine = L.geoJSON(geometry, { style: { color: '#8ce06b', weight: 5, opacity: 0.92, lineCap: 'round' } }).addTo(map);
      map.fitBounds(routeLine.getBounds(), { padding: [30, 30], maxZoom: 13 });
    } else if (located.length) {
      const bounds = L.latLngBounds(located.map((point) => [point.location.lat, point.location.lon]));
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
    }
    redraw();
  }
  return { update, destroy() { observer.disconnect(); window.removeEventListener('orientationchange', redraw); map.remove(); } };
}

function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }

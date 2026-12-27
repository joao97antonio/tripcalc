export function renderTripList(trips, activeId) {
  if (!trips.length) return '<div class="empty-trips"><span class="empty-icon">▱</span><span>Suas viagens salvas aparecem aqui.</span></div>';
  return trips.map((trip) => `<article class="saved-trip ${trip.id === activeId ? 'is-active' : ''}">
    <button class="saved-trip-open" data-action="load" data-id="${escapeAttr(trip.id)}"><span class="saved-trip-route"><b>${escapeHtml(trip.origin.address || 'Origem')}</b><i>→</i><b>${escapeHtml(trip.destination.address || 'Destino')}</b></span><small>${Number((trip.route.distanceMeters ?? 0) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} km · ${Number(trip.passengers || 1)} passageiros</small></button>
    <button class="icon-button delete-trip" aria-label="Excluir viagem" title="Excluir viagem" data-action="delete" data-id="${escapeAttr(trip.id)}">×</button>
  </article>`).join('');
}

function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }
function escapeAttr(value) { return escapeHtml(value); }

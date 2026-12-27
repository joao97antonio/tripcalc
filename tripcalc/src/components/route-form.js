export function renderRoutePoint(point, kind, index) {
  const title = kind === 'origin' ? 'Ponto de partida' : kind === 'destination' ? 'Chegada' : `Parada ${index + 1}`;
  const marker = kind === 'origin' ? 'A' : kind === 'destination' ? 'B' : String(index + 1);
  return `<div class="route-point ${kind}" data-point="${kind}" data-index="${index}">
    <span class="route-marker">${marker}</span><div class="route-field"><label for="${kind}-${index}">${title}</label><div class="location-control"><input id="${kind}-${index}" data-field="address" value="${escapeAttr(point.address || '')}" placeholder="${kind === 'origin' ? 'Ex.: Curitiba, PR' : kind === 'destination' ? 'Ex.: Florianópolis, SC' : 'Digite uma cidade ou endereço'}" autocomplete="off" /><button type="button" class="geocode-button" data-action="geocode" aria-label="Pesquisar ${title.toLowerCase()}" title="Pesquisar endereço">⌕</button></div><small class="point-status ${point.location ? 'located' : ''}">${point.location ? 'Localização encontrada' : 'Pesquise para posicionar no mapa'}</small></div>
    ${kind === 'stop' ? `<button class="icon-button remove-stop" data-action="remove-stop" aria-label="Remover parada">×</button>` : ''}
  </div>`;
}

function escapeAttr(value) { return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }

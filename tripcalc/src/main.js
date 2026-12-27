import 'leaflet/dist/leaflet.css';
import './styles/main.css';
import { renderRoutePoint } from './components/route-form.js';
import { renderCostSummary } from './components/cost-summary.js';
import { renderTripList } from './components/trip-list.js';
import { createTripMap } from './components/map.js';
import { geocodeAddress } from './services/geocoding.js';
import { getRoadRoute } from './services/routing.js';
import { deleteTrip, listTrips, saveTrip } from './services/storage.js';
import { EXPENSE_TYPES } from './calculations/expenses.js';
import { calculateTrip } from './calculations/trip.js';

const root = document.querySelector('#app');
const newTrip = () => ({ id: null, name: '', origin: { address: '', location: null }, stops: [], destination: { address: '', location: null }, passengers: '1', kmPerLiter: '', pricePerLiter: '', distanceKm: '', durationSeconds: null, geometry: null, expenses: { tolls: '', food: '', lodging: '', parking: '', other: '' }, distanceSource: 'manual' });
let trip = newTrip();
let map;
let busy = false;

root.innerHTML = `<header class="topbar"><a class="brand" href="#" aria-label="TripCalc início"><span class="brand-mark">tc</span><span>trip<span>calc</span></span></a><div class="topbar-right"><span class="offline-badge"><i></i> Salvo neste dispositivo</span><span class="avatar">T</span></div></header>
<main class="page-shell"><section class="page-heading"><div><div class="eyebrow heading-eyebrow"><span class="heading-spark">✳</span> PLANEJAMENTO DE VIAGEM</div><h1>Sua próxima viagem,<br class="mobile-break"> <em>no controle.</em></h1><p>Trace o caminho, estime os custos e aproveite a estrada.</p></div><button class="button button-quiet new-trip" data-action="new">＋ <span>Nova viagem</span></button></section>
<div class="workspace"><section class="panel editor-panel" aria-label="Configuração da viagem"><div class="panel-heading"><div class="panel-heading-icon">⌖</div><div><h2>Monte seu roteiro</h2><p>Defina os pontos e os dados da viagem.</p></div><span class="step-count">01 <i>/ 03</i></span></div>
<div class="section-label"><span>ROTEIRO</span><span class="route-caption">Ordene suas paradas</span></div><div class="route-list" id="route-list"></div><button class="add-stop" data-action="add-stop"><span>＋</span> Adicionar parada</button>
<div class="form-divider"></div><div class="section-label"><span>VEÍCULO E VIAGEM</span><span class="unit-caption">* campos necessários para cálculo</span></div>
<div class="field-grid vehicle-grid"><label class="field"><span>Passageiros</span><div class="input-wrap"><input data-trip="passengers" type="number" min="1" step="1" inputmode="numeric"><span class="input-suffix">pessoas</span></div></label><label class="field"><span>Consumo médio</span><div class="input-wrap"><input data-trip="kmPerLiter" type="number" min="0.1" step="0.1" inputmode="decimal" placeholder="Ex.: 12"><span class="input-suffix">km/L</span></div></label><label class="field"><span>Combustível</span><div class="input-wrap"><span class="input-prefix">R$</span><input data-trip="pricePerLiter" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0,00"><span class="input-suffix">/ litro</span></div></label><label class="field"><span>Distância da viagem</span><div class="input-wrap"><input data-trip="distanceKm" type="number" min="0" step="0.1" inputmode="decimal" placeholder="Calcule a rota"><span class="input-suffix">km</span></div></label></div>
<div class="route-actions"><button class="button button-route" data-action="route">${iconRoute()} Calcular rota</button><span class="source-note" id="source-note">Você também pode informar a distância manualmente.</span></div>
<div class="duration-row"><span>Tempo estimado de direção</span><strong id="duration-value">—</strong></div>
<div class="form-divider expense-divider"></div><div class="section-label expense-label"><span>OUTRAS DESPESAS</span><span class="optional-pill">OPCIONAL</span></div><div class="expense-grid">${EXPENSE_TYPES.map(([key, label]) => `<label class="field expense-field"><span>${label}</span><div class="input-wrap"><span class="input-prefix">R$</span><input data-expense="${key}" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0,00"></div></label>`).join('')}</div>
<div class="editor-footer"><span class="privacy-note"><span>◈</span> Seus dados ficam salvos só aqui.</span><button class="button button-save" data-action="save">Salvar viagem <span>→</span></button></div></section>
<section class="right-column"><section class="map-card"><div class="map-heading"><div><div class="eyebrow">VISÃO GERAL</div><h2>Seu caminho</h2></div><span class="map-live"><i></i> MAPA</span></div><div class="map-wrap"><div id="map" aria-label="Mapa da viagem"></div><div class="map-empty" id="map-empty"><span class="map-empty-mark">⌖</span><strong>O mapa começa aqui.</strong><span>Pesquise seus pontos para visualizar o roteiro.</span></div></div><div class="map-legend"><span><i class="legend-dot start-dot"></i> Partida</span><span><i class="legend-dot stop-dot"></i> Paradas</span><span><i class="legend-dot finish-dot"></i> Chegada</span></div></section>
<section class="summary-card"><div class="summary-heading"><div><div class="eyebrow">PREVISÃO DE CUSTOS</div><h2>Resumo da viagem</h2></div><span class="summary-orbit">◉</span></div><div id="cost-summary"></div><div class="distance-strip"><span><i>↗</i> Distância total</span><strong id="distance-value">— <small>km</small></strong></div><p class="estimate-note"><span>ⓘ</span> Estimativa baseada nos dados informados. Valores reais podem variar.</p></section></section></div>
<section class="saved-panel"><div class="saved-heading"><div><div class="eyebrow">SUA COLEÇÃO</div><h2>Viagens salvas</h2></div><span class="saved-count" id="saved-count">0</span></div><div class="saved-list" id="saved-list"></div></section>
<footer class="app-footer"><span>TripCalc <b>·</b> feito para a estrada</span><span>Mapas © OpenStreetMap contributors</span></footer></main><div class="toast" role="status" aria-live="polite"></div>`;

map = createTripMap(document.querySelector('#map'));
const toastElement = document.querySelector('.toast');
let toastTimer;
function notify(message, error = false) { toastElement.textContent = message; toastElement.classList.toggle('error', error); toastElement.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastElement.classList.remove('visible'), 3500); }
function points() { return [trip.origin, ...trip.stops, trip.destination]; }
function parsed(value) { return value === '' ? NaN : Number(value); }
function durationText(seconds) { if (!Number.isFinite(seconds)) return '—'; const minutes = Math.round(seconds / 60); const hours = Math.floor(minutes / 60); const rest = minutes % 60; return hours ? `${hours}h ${String(rest).padStart(2, '0')}min` : `${rest} min`; }
function setValues() {
  document.querySelectorAll('[data-trip]').forEach((input) => { input.value = trip[input.dataset.trip] ?? ''; });
  document.querySelectorAll('[data-expense]').forEach((input) => { input.value = trip.expenses[input.dataset.expense] ?? ''; });
}
function renderRoute() {
  const routeList = document.querySelector('#route-list');
  routeList.innerHTML = [renderRoutePoint(trip.origin, 'origin', 0), ...trip.stops.map((stop, index) => renderRoutePoint(stop, 'stop', index)), renderRoutePoint(trip.destination, 'destination', 0)].join('');
  routeList.querySelectorAll('[data-point="stop"]').forEach((row) => {
    const controls = document.createElement('span'); controls.className = 'reorder-controls';
    controls.innerHTML = `<button class="icon-button" data-action="move-up" aria-label="Mover parada para cima" ${Number(row.dataset.index) === 0 ? 'disabled' : ''}>↑</button><button class="icon-button" data-action="move-down" aria-label="Mover parada para baixo" ${Number(row.dataset.index) === trip.stops.length - 1 ? 'disabled' : ''}>↓</button>`;
    row.append(controls);
  });
  map.update(points(), trip.geometry);
  document.querySelector('#map-empty').classList.toggle('hidden', points().some((point) => point.location));
}
function recalculate() {
  const inputDistance = parsed(trip.distanceKm);
  const validDistance = Number.isFinite(inputDistance) && inputDistance >= 0;
  let result = null;
  if (validDistance && Number(trip.passengers) >= 1 && Number(trip.kmPerLiter) > 0 && Number.isFinite(parsed(trip.pricePerLiter)) && parsed(trip.pricePerLiter) >= 0) {
    try { result = calculateTrip({ distanceKm: inputDistance, kmPerLiter: parsed(trip.kmPerLiter), pricePerLiter: parsed(trip.pricePerLiter), passengers: Number(trip.passengers), expenses: Object.fromEntries(Object.entries(trip.expenses).map(([key, value]) => [key, value === '' ? 0 : parsed(value)])) }); } catch { result = null; }
  }
  document.querySelector('#cost-summary').innerHTML = renderCostSummary(result, trip);
  document.querySelector('#distance-value').innerHTML = validDistance ? `${inputDistance.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} <small>km</small>` : '— <small>km</small>';
  document.querySelector('#duration-value').textContent = durationText(trip.durationSeconds);
  document.querySelector('#saved-list').innerHTML = renderTripList(trip.id);
  document.querySelector('#saved-count').textContent = listTrips().length;
}
function refresh() { renderRoute(); setValues(); recalculate(); }
function updateMap() { map.update(points(), trip.geometry); document.querySelector('#map-empty').classList.toggle('hidden', !points().some((point) => point.location)); }
function setBusy(value, button) { busy = value; if (button) { button.disabled = value; button.classList.toggle('loading', value); } }

root.addEventListener('input', (event) => {
  const input = event.target;
  if (input.matches('[data-trip]')) { trip[input.dataset.trip] = input.value; if (input.dataset.trip === 'distanceKm') { trip.distanceSource = 'manual'; trip.durationSeconds = null; trip.geometry = null; updateMap(); document.querySelector('#source-note').textContent = 'Distância informada manualmente.'; } recalculate(); }
  if (input.matches('[data-expense]')) { trip.expenses[input.dataset.expense] = input.value; recalculate(); }
  if (input.matches('[data-field="address"]')) { const row = input.closest('[data-point]'); const point = pointFor(row); point.address = input.value; point.location = null; trip.geometry = null; updateMap(); }
});
function pointFor(row) { return row.dataset.point === 'origin' ? trip.origin : row.dataset.point === 'destination' ? trip.destination : trip.stops[Number(row.dataset.index)]; }

root.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]'); if (!button || busy) return;
  const action = button.dataset.action;
  if (action === 'add-stop') { trip.stops.push({ address: '', location: null }); renderRoute(); return; }
  if (action === 'remove-stop') { trip.stops.splice(Number(button.closest('[data-point]').dataset.index), 1); trip.geometry = null; renderRoute(); return; }
  if (action === 'move-up' || action === 'move-down') { const index = Number(button.closest('[data-point]').dataset.index); const target = action === 'move-up' ? index - 1 : index + 1; [trip.stops[index], trip.stops[target]] = [trip.stops[target], trip.stops[index]]; trip.geometry = null; renderRoute(); return; }
  if (action === 'geocode') {
    const row = button.closest('[data-point]'); const point = pointFor(row); const input = row.querySelector('[data-field="address"]');
    setBusy(true, button); row.querySelector('.point-status').textContent = 'Pesquisando endereço…';
    try { point.address = input.value.trim(); point.location = await geocodeAddress(point.address); trip.geometry = null; row.querySelector('.point-status').textContent = 'Localização encontrada'; row.querySelector('.point-status').classList.add('located'); updateMap(); }
    catch (error) { row.querySelector('.point-status').textContent = error.message; row.querySelector('.point-status').classList.remove('located'); notify(error.message, true); }
    finally { setBusy(false, button); }
    return;
  }
  if (action === 'route') {
    setBusy(true, button); const oldText = button.innerHTML; button.innerHTML = 'Calculando…';
    try { const route = await getRoadRoute(points().map((point) => point.location)); trip.distanceKm = String(Number(route.distanceKm.toFixed(1))); trip.durationSeconds = route.durationSeconds; trip.geometry = route.geometry; trip.distanceSource = 'route'; setValues(); updateMap(); recalculate(); document.querySelector('#source-note').textContent = 'Distância e tempo estimados pela rota rodoviária.'; notify('Rota calculada com sucesso.'); }
    catch (error) { document.querySelector('#source-note').textContent = 'Serviço indisponível. Informe a distância manualmente.'; notify(error.message, true); }
    finally { setBusy(false, button); button.innerHTML = oldText; }
    return;
  }
  if (action === 'save') {
    if (!trip.origin.address.trim() || !trip.destination.address.trim()) { notify('Informe origem e destino antes de salvar.', true); return; }
    if (trip.distanceKm === '' || !Number.isFinite(parsed(trip.distanceKm)) || parsed(trip.distanceKm) < 0) { notify('Calcule a rota ou informe uma distância válida antes de salvar.', true); return; }
    trip = saveTrip({ ...trip }); recalculate(); notify('Viagem salva neste dispositivo.'); return;
  }
  if (action === 'new') { trip = newTrip(); refresh(); document.querySelector('.editor-panel').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (action === 'load') { const saved = listTrips().find((item) => item.id === button.dataset.id); if (saved) { trip = structuredClone(saved); refresh(); notify('Viagem carregada.'); } return; }
  if (action === 'delete') { deleteTrip(button.dataset.id); if (trip.id === button.dataset.id) trip.id = null; recalculate(); notify('Viagem excluída.'); }
});

refresh();

function iconRoute() { return '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="15" r="2"/><circle cx="16" cy="5" r="2"/><path d="M6 15h2.5a3 3 0 0 0 3-3V8a3 3 0 0 1 3-3"/></svg>'; }

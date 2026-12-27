import { ROUTE_STATUS } from './route-state.js';

export const TRIP_SCHEMA_VERSION = 1;
export const TRIP_CURRENCY = 'BRL';
export const EXPENSE_CATEGORIES = Object.freeze(['tolls', 'food', 'lodging', 'parking', 'other']);

// Domain locations use named latitude/longitude fields. GeoJSON remains [longitude, latitude].

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROUTE_STATUSES = new Set(Object.values(ROUTE_STATUS));

export function createId() {
  if (!globalThis.crypto?.randomUUID) throw new Error('Este ambiente não oferece geração segura de UUID.');
  return globalThis.crypto.randomUUID();
}

export function createTrip({ id = createId(), now = new Date().toISOString(), idFactory = createId } = {}) {
  const point = () => ({ id: idFactory(), address: '', location: null });
  return {
    schemaVersion: TRIP_SCHEMA_VERSION,
    id,
    name: '',
    origin: point(),
    stops: [],
    destination: point(),
    passengers: 1,
    kmPerLiter: null,
    currency: TRIP_CURRENCY,
    fuelPricePerLiterCents: null,
    expenses: Object.fromEntries(EXPENSE_CATEGORIES.map((category) => [category, 0])),
    route: {
      status: ROUTE_STATUS.NOT_CALCULATED,
      source: null,
      distanceMeters: null,
      durationSeconds: null,
      geometry: null,
    },
    createdAt: now,
    updatedAt: now,
    revision: 0,
  };
}

export function createTripPoint({ id = createId(), address = '', location = null, position } = {}) {
  return { id, ...(position === undefined ? {} : { position }), address, location };
}

export function validateTrip(trip) {
  const errors = [];
  if (!trip || typeof trip !== 'object' || Array.isArray(trip)) return ['A viagem deve ser um objeto.'];
  if (trip.schemaVersion !== TRIP_SCHEMA_VERSION) errors.push('Versão do modelo da viagem inválida.');
  if (!isUuid(trip.id)) errors.push('Identificador da viagem inválido.');
  if (typeof trip.name !== 'string') errors.push('Nome da viagem inválido.');
  if (trip.currency !== TRIP_CURRENCY) errors.push('A moeda da viagem deve ser BRL.');
  if (!Number.isInteger(trip.passengers) || trip.passengers < 1) errors.push('A quantidade de passageiros deve ser um inteiro maior que zero.');
  if (trip.kmPerLiter !== null && (!isFiniteNumber(trip.kmPerLiter) || trip.kmPerLiter <= 0)) errors.push('O consumo deve ser maior que zero ou nulo.');
  if (trip.fuelPricePerLiterCents !== null && !isNonNegativeInteger(trip.fuelPricePerLiterCents)) errors.push('O preço por litro deve ser um inteiro não negativo em centavos ou nulo.');
  if (!isUtcIsoDate(trip.createdAt)) errors.push('Data de criação inválida; use ISO 8601 UTC.');
  if (!isUtcIsoDate(trip.updatedAt)) errors.push('Data de atualização inválida; use ISO 8601 UTC.');
  if (!isNonNegativeInteger(trip.revision)) errors.push('Revisão inválida.');

  if (!isValidPoint(trip.origin)) errors.push('Origem inválida.');
  if (!isValidPoint(trip.destination)) errors.push('Destino inválido.');
  const endpointIds = [trip.origin?.id, trip.destination?.id].filter(Boolean);
  if (new Set(endpointIds).size !== endpointIds.length) errors.push('Origem e destino devem ter identificadores diferentes.');
  if (!Array.isArray(trip.stops)) errors.push('Paradas devem ser uma lista.');
  else {
    const ids = new Set([trip.origin?.id, trip.destination?.id].filter(Boolean));
    trip.stops.forEach((stop, index) => {
      if (!isValidPoint(stop) || !Number.isInteger(stop.position) || stop.position < 0) errors.push(`Parada ${index + 1} inválida.`);
      if (stop?.id && ids.has(stop.id)) errors.push(`Identificador repetido na parada ${index + 1}.`);
      if (stop?.id) ids.add(stop.id);
    });
    const positions = trip.stops.map((stop) => stop?.position).sort((a, b) => a - b);
    if (positions.some((position, index) => position !== index)) errors.push('As posições das paradas devem ser únicas e sequenciais a partir de zero.');
  }
  if (!trip.expenses || typeof trip.expenses !== 'object' || Array.isArray(trip.expenses)) errors.push('Despesas inválidas.');
  else for (const category of EXPENSE_CATEGORIES) {
    if (!isNonNegativeInteger(trip.expenses[category])) errors.push(`Despesa ${category} deve ser um inteiro não negativo em centavos.`);
  }

  errors.push(...validateRoute(trip.route));
  if (trip.route?.status === ROUTE_STATUS.VALID && [trip.origin, ...(Array.isArray(trip.stops) ? trip.stops : []), trip.destination].some((point) => !isValidCoordinate(point?.location))) {
    errors.push('Uma rota válida exige coordenadas válidas em todos os pontos.');
  }
  return errors;
}

export function assertValidTrip(trip) {
  const errors = validateTrip(trip);
  if (errors.length) throw new TypeError(`Viagem inválida: ${errors.join(' ')}`);
  return trip;
}

export function isUuid(value) {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function isValidCoordinate(location) {
  return !!location
    && isFiniteNumber(location.latitude) && location.latitude >= -90 && location.latitude <= 90
    && isFiniteNumber(location.longitude) && location.longitude >= -180 && location.longitude <= 180;
}

export function isValidPoint(point) {
  return !!point && typeof point === 'object' && isUuid(point.id)
    && typeof point.address === 'string'
    && (point.location === null || (isValidCoordinate(point.location) && (point.location.label === undefined || typeof point.location.label === 'string')));
}

function validateRoute(route) {
  if (!route || typeof route !== 'object' || !ROUTE_STATUSES.has(route.status)) return ['Estado da rota inválido.'];
  const hasDistance = route.distanceMeters !== null;
  const hasDuration = route.durationSeconds !== null;
  if (hasDistance && !isNonNegativeInteger(route.distanceMeters)) return ['Distância da rota inválida; use metros inteiros.'];
  if (hasDuration && !isNonNegativeInteger(route.durationSeconds)) return ['Duração da rota inválida; use segundos inteiros.'];
  if (route.status === ROUTE_STATUS.VALID) {
    if (route.source !== 'osrm' || !hasDistance || !hasDuration || !isValidGeometry(route.geometry)) return ['Uma rota válida exige origem OSRM, distância, duração e geometria válidas.'];
  } else if (route.status === ROUTE_STATUS.MANUAL) {
    if (route.source !== 'manual' || !hasDistance || hasDuration || route.geometry !== null) return ['Uma distância manual exige metros, origem manual e não pode incluir geometria ou duração.'];
  } else if (route.status === ROUTE_STATUS.FAILED) {
    // FAILED preserva uma distância apenas quando ela continua explicitamente manual.
    if (route.geometry !== null || hasDuration
      || (route.source === null && hasDistance)
      || (route.source === 'manual' && !hasDistance)
      || (route.source !== null && route.source !== 'manual')) return ['Estado de falha contém dados incompatíveis.'];
  } else if (route.status === ROUTE_STATUS.STALE || route.status === ROUTE_STATUS.NOT_CALCULATED) {
    if (route.source !== null || hasDistance || hasDuration || route.geometry !== null) return ['Uma rota não calculada ou desatualizada não pode expor resultado anterior.'];
  }
  return [];
}

function isValidGeometry(geometry) {
  return geometry?.type === 'LineString' && Array.isArray(geometry.coordinates) && geometry.coordinates.length >= 2
    && geometry.coordinates.every((coordinate) => Array.isArray(coordinate) && coordinate.length >= 2
      && isFiniteNumber(coordinate[0]) && coordinate[0] >= -180 && coordinate[0] <= 180
      && isFiniteNumber(coordinate[1]) && coordinate[1] >= -90 && coordinate[1] <= 90);
}

function isFiniteNumber(value) { return typeof value === 'number' && Number.isFinite(value); }
function isNonNegativeInteger(value) { return Number.isSafeInteger(value) && value >= 0; }
function isUtcIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(value)) return false;
  const date = new Date(value);
  const normalized = value.replace(/(?:\.(\d{1,3}))?Z$/, (_, milliseconds = '') => `.${milliseconds.padEnd(3, '0')}Z`);
  return Number.isFinite(date.getTime()) && date.toISOString() === normalized;
}

import { assertValidTrip, createId, EXPENSE_CATEGORIES, isUuid, TRIP_CURRENCY, TRIP_SCHEMA_VERSION } from './trip.js';
import { ROUTE_STATUS } from './route-state.js';
import { kilometersToMeters, metersToKilometers, reaisToCents, centsToReais, secondsToDuration } from './units.js';

// A fronteira mantém o formato antigo de LocalStorage e adiciona apenas metadados opcionais.
export function fromLegacyTrip(legacy, { idFactory = createId, now = new Date().toISOString() } = {}) {
  if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) throw new TypeError('Registro legado de viagem inválido.');
  if (!legacy.origin || typeof legacy.origin !== 'object' || !legacy.destination || typeof legacy.destination !== 'object') {
    throw new TypeError('Origem ou destino ausente no registro legado.');
  }
  if (!Array.isArray(legacy.stops)) throw new TypeError('A lista de paradas do registro legado é inválida.');
  if (!legacy.expenses || typeof legacy.expenses !== 'object' || Array.isArray(legacy.expenses)) throw new TypeError('Despesas do registro legado são inválidas.');
  const stableId = (value, field) => {
    if (value === undefined || value === null) return idFactory();
    if (!isUuid(value)) throw new TypeError(`Identificador inválido em ${field}.`);
    return value;
  };
  const stops = legacy.stops;
  const location = (point) => {
    if (!point?.location) return null;
    const latitude = legacyNumber(point.location.lat);
    const longitude = legacyNumber(point.location.lon);
    if (latitude === null || longitude === null || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
    return {
      latitude, longitude,
      ...(typeof point.location.label === 'string' ? { label: point.location.label } : {}),
    };
  };
  const moneyOrNull = (value) => value === '' || value === null || value === undefined ? null : reaisToCents(value);
  const distanceMeters = legacy.distanceKm === '' || legacy.distanceKm === null || legacy.distanceKm === undefined
    ? null : kilometersToMeters(legacy.distanceKm);
  const legacyStatus = legacy.routeStatus;
  if (legacyStatus !== undefined && !Object.values(ROUTE_STATUS).includes(legacyStatus)) throw new TypeError(`Estado legado de rota desconhecido: ${legacyStatus}.`);
  let status = Object.values(ROUTE_STATUS).includes(legacyStatus) ? legacyStatus : null;
  if (!status) {
    if (legacy.distanceSource === 'route') {
      status = legacy.geometry && legacyNumber(legacy.durationSeconds) !== null && distanceMeters !== null
        ? ROUTE_STATUS.VALID : ROUTE_STATUS.STALE;
    } else status = distanceMeters === null ? ROUTE_STATUS.NOT_CALCULATED : ROUTE_STATUS.MANUAL;
  }
  if (status === ROUTE_STATUS.VALID && legacyNumber(legacy.durationSeconds) === null) status = ROUTE_STATUS.STALE;
  if (status === ROUTE_STATUS.STALE && legacy.distanceSource === 'manual' && distanceMeters !== null) status = ROUTE_STATUS.MANUAL;
  let route;
  if (status === ROUTE_STATUS.VALID) {
    route = {
      status, source: 'osrm', distanceMeters,
      durationSeconds: secondsToDuration(legacyNumber(legacy.durationSeconds)), geometry: legacy.geometry,
    };
  } else if (status === ROUTE_STATUS.MANUAL) {
    route = { status, source: 'manual', distanceMeters, durationSeconds: null, geometry: null };
  } else if (status === ROUTE_STATUS.FAILED && legacy.distanceSource === 'manual' && distanceMeters !== null) {
    route = { status, source: 'manual', distanceMeters, durationSeconds: null, geometry: null };
  } else {
    route = { status, source: null, distanceMeters: null, durationSeconds: null, geometry: null };
  }
  const stablePoint = (point, position) => ({
    id: stableId(point?.id, 'ponto'),
    ...(position === undefined ? {} : { position: Number.isInteger(point?.position) ? point.position : position }),
    address: typeof point?.address === 'string' ? point.address : '',
    location: location(point),
  });
  const expenses = Object.fromEntries(EXPENSE_CATEGORIES.map((category) => [category, legacy.expenses?.[`${category}Cents`] ?? null]));
  for (const category of EXPENSE_CATEGORIES) {
    if (expenses[category] === null) expenses[category] = legacy.expenses?.[category] === '' || legacy.expenses?.[category] === undefined
      ? 0 : reaisToCents(legacy.expenses[category]);
  }
  const createdAt = validDate(legacy.createdAt) ? legacy.createdAt : validDate(legacy.updatedAt) ? legacy.updatedAt : now;
  const updatedAt = validDate(legacy.updatedAt) ? legacy.updatedAt : now;
  const trip = {
    schemaVersion: TRIP_SCHEMA_VERSION,
    id: stableId(legacy.id, 'viagem'),
    name: typeof legacy.name === 'string' ? legacy.name : '',
    origin: stablePoint(legacy.origin, undefined),
    stops: stops.map((stop, position) => stablePoint(stop, position)).sort((a, b) => a.position - b.position),
    destination: stablePoint(legacy.destination, undefined),
    passengers: Number(legacy.passengers || 1),
    kmPerLiter: legacy.kmPerLiter === '' || legacy.kmPerLiter === null || legacy.kmPerLiter === undefined ? null : Number(legacy.kmPerLiter),
    currency: legacy.currency || TRIP_CURRENCY,
    fuelPricePerLiterCents: legacy.fuelPricePerLiterCents ?? moneyOrNull(legacy.pricePerLiter),
    expenses,
    route,
    createdAt,
    updatedAt,
    revision: Number.isSafeInteger(legacy.revision) && legacy.revision >= 0 ? legacy.revision : 0,
  };
  trip.stops.forEach((stop, position) => { stop.position = position; });
  return assertValidTrip(trip);
}

export function toLegacyTrip(trip) {
  assertValidTrip(trip);
  const point = ({ id, address, location, position }) => ({
    id, ...(position === undefined ? {} : { position }), address,
    location: location ? { lat: location.latitude, lon: location.longitude, ...(location.label ? { label: location.label } : {}) } : null,
  });
  const route = trip.route;
  const distanceMeters = route.distanceMeters;
  return {
    id: trip.id,
    name: trip.name,
    origin: point(trip.origin),
    stops: trip.stops.map(point),
    destination: point(trip.destination),
    passengers: String(trip.passengers),
    kmPerLiter: trip.kmPerLiter === null ? '' : String(trip.kmPerLiter),
    pricePerLiter: trip.fuelPricePerLiterCents === null ? '' : String(centsToReais(trip.fuelPricePerLiterCents)),
    distanceKm: distanceMeters === null ? '' : String(metersToKilometers(distanceMeters)),
    durationSeconds: route.durationSeconds,
    geometry: route.geometry,
    expenses: Object.fromEntries(EXPENSE_CATEGORIES.map((category) => [category, String(centsToReais(trip.expenses[category]))])),
    distanceSource: route.source === 'osrm' ? 'route' : route.source === 'manual' ? 'manual' : '',
    routeStatus: route.status,
    currency: trip.currency,
    createdAt: trip.createdAt,
    updatedAt: trip.updatedAt,
    revision: trip.revision,
  };
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(value)) return false;
  const date = new Date(value);
  const normalized = value.replace(/(?:\.(\d{1,3}))?Z$/, (_, milliseconds = '') => `.${milliseconds.padEnd(3, '0')}Z`);
  return Number.isFinite(date.getTime()) && date.toISOString() === normalized;
}

function legacyNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

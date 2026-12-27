import test from 'node:test';
import assert from 'node:assert/strict';
import { fromLegacyTrip, toLegacyTrip } from './legacy-trip-adapter.js';
import { assertTripRepository } from './contracts.js';
import { ROUTE_EVENT, ROUTE_STATUS, transitionRouteStatus } from './route-state.js';
import { assertValidTrip, createTrip, isValidCoordinate, validateTrip } from './trip.js';
import { centsToReais, kilometersToMeters, metersToKilometers, reaisToCents, secondsToDuration } from './units.js';

const uuid = (last) => `00000000-0000-4000-8000-${String(last).padStart(12, '0')}`;
const clock = '2026-12-27T15:30:00.000Z';
const sequence = () => { let next = 10; return () => uuid(next++); };

test('cria viagem canônica com IDs, datas UTC, moeda e estrutura de domínio', () => {
  const trip = createTrip({ id: uuid(1), now: clock, idFactory: sequence() });
  assert.equal(trip.schemaVersion, 1);
  assert.equal(trip.id, uuid(1));
  assert.equal(trip.origin.id, uuid(10));
  assert.equal(trip.destination.id, uuid(11));
  assert.equal(trip.currency, 'BRL');
  assert.equal(trip.createdAt, clock);
  assert.equal(trip.updatedAt, clock);
  assert.deepEqual(trip.expenses, { tolls: 0, food: 0, lodging: 0, parking: 0, other: 0 });
  assert.deepEqual(trip.route, { status: ROUTE_STATUS.NOT_CALCULATED, source: null, distanceMeters: null, durationSeconds: null, geometry: null });
  assert.deepEqual(validateTrip(trip), []);
  trip.updatedAt = '2026-12-27T15:30:00.1Z';
  assert.deepEqual(validateTrip(trip), []);
});

test('mantém IDs de viagem e pontos estáveis e ordena paradas por posição explícita', () => {
  const factory = sequence();
  const trip = createTrip({ id: uuid(1), now: clock, idFactory: factory });
  trip.stops = [
    { id: uuid(30), position: 1, address: 'B', location: null },
    { id: uuid(20), position: 0, address: 'A', location: null },
  ];
  const legacy = toLegacyTrip(trip);
  const restored = fromLegacyTrip(legacy, { idFactory: sequence(), now: clock });
  assert.equal(restored.id, uuid(1));
  assert.equal(restored.origin.id, trip.origin.id);
  assert.deepEqual(restored.stops.map(({ id, position }) => ({ id, position })), [
    { id: uuid(20), position: 0 }, { id: uuid(30), position: 1 },
  ]);
  assert.deepEqual(validateTrip(restored), []);
});

test('converte moeda, distância e duração para unidades canônicas inteiras', () => {
  assert.equal(reaisToCents('12.34'), 1234);
  assert.equal(centsToReais(1234), 12.34);
  assert.equal(kilometersToMeters('123.456'), 123456);
  assert.equal(metersToKilometers(123456), 123.456);
  assert.equal(secondsToDuration('3661.4'), 3661);
  assert.throws(() => reaisToCents(-1), RangeError);
  assert.throws(() => reaisToCents(true), RangeError);
  assert.throws(() => centsToReais(1.5), RangeError);
  assert.throws(() => kilometersToMeters(''), RangeError);
  assert.throws(() => secondsToDuration(null), RangeError);
});

test('conversão monetária preserva centavos comuns e documenta arredondamento de frações', () => {
  for (const [reais, cents] of [[0.01, 1], [0.1, 10], [0.29, 29], [12.34, 1234], [999.99, 99999]]) {
    assert.equal(reaisToCents(reais), cents);
    assert.equal(reaisToCents(centsToReais(cents)), cents);
  }
  assert.equal(reaisToCents(1.004), 100);
  assert.equal(reaisToCents(1.005), 101);
  assert.equal(reaisToCents(1.006), 101);
  assert.equal(centsToReais(Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER / 100);
  assert.throws(() => reaisToCents(Number.MAX_SAFE_INTEGER / 100 + 1), RangeError);
  for (const invalid of [-0.01, NaN, Infinity, -Infinity, '   ', 'abc']) assert.throws(() => reaisToCents(invalid), RangeError);
  assert.throws(() => centsToReais(Number.MAX_SAFE_INTEGER + 1), RangeError);
});

test('valida latitude/longitude na convenção nomeada latitude e longitude', () => {
  assert.equal(isValidCoordinate({ latitude: -90, longitude: 180 }), true);
  assert.equal(isValidCoordinate({ latitude: 90.01, longitude: 0 }), false);
  assert.equal(isValidCoordinate({ latitude: 0, longitude: -180.01 }), false);
});

test('adaptador legado preserva coordenadas válidas e trata coordenadas ausentes ou fora dos limites como localização ausente', () => {
  const base = { origin: {}, destination: {}, stops: [], expenses: {} };
  const restore = (location) => fromLegacyTrip({ ...base, origin: { location }, destination: { location: { lat: 0, lon: 0 } } }, { now: clock, idFactory: sequence() });
  assert.deepEqual(restore({ lat: '-25.4', lon: '0' }).origin.location, { latitude: -25.4, longitude: 0 });
  for (const location of [{ lat: null, lon: 10 }, { lat: 10, lon: null }, { lat: '', lon: 10 }, { lat: 10, lon: '' }, { lat: 'x', lon: 10 }, { lat: 91, lon: 10 }, { lat: 10, lon: 181 }]) {
    assert.equal(restore(location).origin.location, null);
  }
  for (const invalidCoordinate of [true, false, [], [12], {}, { value: 12 }]) {
    for (const location of [{ lat: invalidCoordinate, lon: 10 }, { lat: 10, lon: invalidCoordinate }]) {
      assert.doesNotThrow(() => restore(location));
      assert.equal(restore(location).origin.location, null);
    }
  }
  assert.deepEqual(restore({ lat: 0, lon: 0 }).origin.location, { latitude: 0, longitude: 0 });
});

test('adaptador legado usa validação consistente para duração numérica e textual', () => {
  const base = {
    origin: { location: { lat: 0, lon: 0 } }, destination: { location: { lat: 1, lon: 1 } }, stops: [], expenses: {},
    distanceKm: '1', distanceSource: 'route', routeStatus: ROUTE_STATUS.VALID,
    geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] },
  };
  for (const durationSeconds of [0, '0', 12, '12']) {
    assert.equal(fromLegacyTrip({ ...base, durationSeconds }, { now: clock, idFactory: sequence() }).route.durationSeconds, Number(durationSeconds));
  }
  for (const durationSeconds of ['', null, 'invalid', NaN]) {
    const trip = fromLegacyTrip({ ...base, durationSeconds }, { now: clock, idFactory: sequence() });
    assert.notEqual(trip.route.status, ROUTE_STATUS.VALID);
    assert.equal(trip.route.durationSeconds, null);
  }
});

test('adaptador legado rejeita tipos e valores não numéricos sem lançar exceções', () => {
  const base = {
    origin: { location: { lat: 0, lon: 0 } }, destination: { location: { lat: 1, lon: 1 } }, stops: [], expenses: {},
    distanceKm: '1', distanceSource: 'route', routeStatus: ROUTE_STATUS.VALID,
    geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] },
  };
  for (const durationSeconds of [true, false, [], [12], {}, NaN, Infinity, -Infinity, '', '   ', Symbol('seconds')]) {
    assert.doesNotThrow(() => fromLegacyTrip({ ...base, durationSeconds }, { now: clock, idFactory: sequence() }));
    const trip = fromLegacyTrip({ ...base, durationSeconds }, { now: clock, idFactory: sequence() });
    assert.notEqual(trip.route.status, ROUTE_STATUS.VALID);
    assert.equal(trip.route.durationSeconds, null);
  }
  for (const durationSeconds of [0, '0', '12.5', ' 12 ']) {
    const trip = fromLegacyTrip({ ...base, durationSeconds }, { now: clock, idFactory: sequence() });
    assert.equal(trip.route.status, ROUTE_STATUS.VALID);
    assert.equal(trip.route.durationSeconds, Math.round(Number(durationSeconds)));
  }
});

test('FAILED permite apenas ausência total ou distância manual coerente', () => {
  const trip = createTrip({ id: uuid(1), now: clock, idFactory: sequence() });
  trip.route.status = ROUTE_STATUS.FAILED;
  assert.deepEqual(validateTrip(trip), []);
  trip.route.source = 'manual';
  trip.route.distanceMeters = 0;
  assert.deepEqual(validateTrip(trip), []);
  trip.route.source = null;
  assert.ok(validateTrip(trip).length);
  trip.route.source = 'osrm';
  assert.ok(validateTrip(trip).length);
  trip.route.source = 'manual';
  trip.route.distanceMeters = null;
  assert.ok(validateTrip(trip).length);
  trip.route.distanceMeters = 10;
  trip.route.durationSeconds = 1;
  assert.ok(validateTrip(trip).length);
  trip.route.durationSeconds = null;
  trip.route.geometry = { type: 'LineString', coordinates: [[0, 0], [1, 1]] };
  assert.ok(validateTrip(trip).length);
});

test('transita estados da rota e invalida resultado anterior ao mudar pontos', () => {
  assert.equal(transitionRouteStatus(ROUTE_STATUS.NOT_CALCULATED, ROUTE_EVENT.POINTS_CHANGED), ROUTE_STATUS.NOT_CALCULATED);
  assert.equal(transitionRouteStatus(ROUTE_STATUS.VALID, ROUTE_EVENT.POINTS_CHANGED), ROUTE_STATUS.STALE);
  assert.equal(transitionRouteStatus(ROUTE_STATUS.FAILED, ROUTE_EVENT.POINTS_CHANGED), ROUTE_STATUS.STALE);
  assert.equal(transitionRouteStatus(ROUTE_STATUS.STALE, ROUTE_EVENT.CALCULATION_SUCCEEDED), ROUTE_STATUS.VALID);
  assert.equal(transitionRouteStatus(ROUTE_STATUS.STALE, ROUTE_EVENT.CALCULATION_FAILED), ROUTE_STATUS.FAILED);
  assert.equal(transitionRouteStatus(ROUTE_STATUS.VALID, ROUTE_EVENT.MANUAL_DISTANCE_SET), ROUTE_STATUS.MANUAL);
  assert.equal(transitionRouteStatus(ROUTE_STATUS.MANUAL, ROUTE_EVENT.CLEARED), ROUTE_STATUS.NOT_CALCULATED);
  assert.equal(transitionRouteStatus(ROUTE_STATUS.MANUAL, ROUTE_EVENT.POINTS_CHANGED), ROUTE_STATUS.MANUAL);
  assert.throws(() => transitionRouteStatus('unknown', ROUTE_EVENT.CLEARED), RangeError);
});

test('adapta o formato legado sem remover os campos persistidos existentes', () => {
  const legacy = {
    id: uuid(90), name: 'Fim de semana', origin: { address: 'Curitiba', location: { lat: -25.43, lon: -49.27 } },
    stops: [{ address: 'Joinville', location: null }], destination: { address: 'Florianópolis', location: { lat: -27.59, lon: -48.55 } },
    passengers: '2', kmPerLiter: '12', pricePerLiter: '5.8', distanceKm: '300.5', durationSeconds: null,
    geometry: null, expenses: { tolls: '35', food: '', lodging: '0', parking: '', other: '' }, distanceSource: 'manual',
  };
  const canonical = fromLegacyTrip(legacy, { idFactory: sequence(), now: clock });
  const saved = toLegacyTrip(canonical);
  assert.equal(saved.id, legacy.id);
  assert.equal(saved.origin.address, legacy.origin.address);
  assert.equal(saved.passengers, legacy.passengers);
  assert.equal(saved.pricePerLiter, legacy.pricePerLiter);
  assert.equal(saved.distanceKm, legacy.distanceKm);
  assert.deepEqual(saved.expenses, { tolls: '35', food: '0', lodging: '0', parking: '0', other: '0' });
  assert.equal(saved.distanceSource, legacy.distanceSource);
  assert.ok(saved.origin.id);
  assert.ok(saved.destination.id);
  assert.ok(saved.stops[0].id);
  assert.equal(saved.stops[0].position, 0);
  assert.equal(saved.routeStatus, ROUTE_STATUS.MANUAL);
  assert.equal(canonical.fuelPricePerLiterCents, 580);
  assert.equal(canonical.route.distanceMeters, 300500);
  assert.equal(canonical.expenses.tolls, 3500);
});

test('preserva IDs legados válidos, cria os ausentes e rejeita IDs inválidos ou duplicados', () => {
  const legacy = { id: uuid(90), origin: { id: uuid(91) }, destination: { id: uuid(92) }, stops: [{ id: uuid(93) }], expenses: {} };
  const restored = fromLegacyTrip(legacy, { now: clock, idFactory: sequence() });
  assert.deepEqual([restored.id, restored.origin.id, restored.destination.id, restored.stops[0].id], [uuid(90), uuid(91), uuid(92), uuid(93)]);
  const absent = fromLegacyTrip({ ...legacy, id: undefined, origin: {}, destination: {}, stops: [{}] }, { now: clock, idFactory: sequence() });
  assert.deepEqual([absent.id, absent.origin.id, absent.stops[0].id, absent.destination.id], [uuid(10), uuid(11), uuid(12), uuid(13)]);
  assert.throws(() => fromLegacyTrip({ ...legacy, id: 'not-a-uuid' }, { now: clock }), /Identificador inválido/);
  assert.throws(() => fromLegacyTrip({ ...legacy, origin: { id: '' } }, { now: clock }), /Identificador inválido/);
  assert.throws(() => fromLegacyTrip({ ...legacy, destination: { id: uuid(91) } }, { now: clock }), /identificadores diferentes/);
  assert.throws(() => fromLegacyTrip({ ...legacy, stops: [{ id: uuid(91) }] }, { now: clock }), /Identificador repetido/);
});

test('normaliza o objeto completo da rota para estados manual, obsoleto, falho, válido e limpo', () => {
  const base = {
    id: uuid(70), origin: { id: uuid(71), location: { lat: -25, lon: -49 } },
    destination: { id: uuid(72), location: { lat: -27, lon: -48 } }, stops: [], expenses: {},
  };
  const manual = fromLegacyTrip({ ...base, distanceKm: '10.2', distanceSource: 'manual', routeStatus: ROUTE_STATUS.MANUAL }, { now: clock });
  assert.deepEqual(manual.route, { status: ROUTE_STATUS.MANUAL, source: 'manual', distanceMeters: 10200, durationSeconds: null, geometry: null });
  const manualAfterFailure = fromLegacyTrip({ ...base, distanceKm: '10.2', distanceSource: 'manual', routeStatus: ROUTE_STATUS.FAILED }, { now: clock });
  assert.deepEqual(manualAfterFailure.route, { status: ROUTE_STATUS.FAILED, source: 'manual', distanceMeters: 10200, durationSeconds: null, geometry: null });
  const stale = fromLegacyTrip({ ...base, distanceKm: '10.2', distanceSource: 'route', routeStatus: ROUTE_STATUS.STALE, durationSeconds: 600, geometry: { type: 'LineString', coordinates: [[-49, -25], [-48, -27]] } }, { now: clock });
  assert.deepEqual(stale.route, { status: ROUTE_STATUS.STALE, source: null, distanceMeters: null, durationSeconds: null, geometry: null });
  const failedCalculated = fromLegacyTrip({ ...base, distanceKm: '', distanceSource: '', routeStatus: ROUTE_STATUS.FAILED }, { now: clock });
  assert.deepEqual(failedCalculated.route, { status: ROUTE_STATUS.FAILED, source: null, distanceMeters: null, durationSeconds: null, geometry: null });
  const valid = fromLegacyTrip({ ...base, distanceKm: '10.2', distanceSource: 'route', routeStatus: ROUTE_STATUS.VALID, durationSeconds: 600, geometry: { type: 'LineString', coordinates: [[-49, -25], [-48, -27]] } }, { now: clock });
  assert.deepEqual(valid.route, { status: ROUTE_STATUS.VALID, source: 'osrm', distanceMeters: 10200, durationSeconds: 600, geometry: { type: 'LineString', coordinates: [[-49, -25], [-48, -27]] } });
  const cleared = fromLegacyTrip({ ...base, distanceKm: '', distanceSource: '', routeStatus: ROUTE_STATUS.NOT_CALCULATED }, { now: clock });
  assert.deepEqual(cleared.route, { status: ROUTE_STATUS.NOT_CALCULATED, source: null, distanceMeters: null, durationSeconds: null, geometry: null });
});

test('rejeita modelo com coordenada, posição ou estado de rota inválido', () => {
  const trip = createTrip({ id: uuid(1), now: clock, idFactory: sequence() });
  trip.origin.location = { latitude: 91, longitude: 0 };
  trip.stops = [{ id: uuid(22), position: 1, address: 'Parada', location: null }];
  trip.route.status = 'inexistente';
  assert.throws(() => assertValidTrip(trip), TypeError);
});

test('declara o contrato de repositório assíncrono e rejeita adaptador incompleto', () => {
  const repository = { list() {}, getById() {}, save() {}, delete() {} };
  assert.equal(assertTripRepository(repository), repository);
  assert.throws(() => assertTripRepository({ list() {} }), /getById, save, delete/);
});

test('não converte silenciosamente um registro legado estruturalmente corrompido', () => {
  assert.throws(() => fromLegacyTrip({ id: uuid(5), stops: [], expenses: {} }), /Origem ou destino ausente/);
});

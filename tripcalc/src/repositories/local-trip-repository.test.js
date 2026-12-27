import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalTripRepository, TripRepositoryDataError } from './local-trip-repository.js';
import { createLocalStorageAdapter, STORAGE_KEY } from '../services/storage.js';
import { createTrip } from '../domain/trip.js';
import { toLegacyTrip } from '../domain/legacy-trip-adapter.js';

const ID_A = '123e4567-e89b-42d3-a456-426614174000';
const ID_B = '223e4567-e89b-42d3-a456-426614174000';
const POINT_IDS = ['323e4567-e89b-42d3-a456-426614174000', '423e4567-e89b-42d3-a456-426614174000'];

function makeTrip(id = ID_A, suffix = '') {
  const trip = createTrip({ id, now: '2026-01-02T03:04:05.000Z', idFactory: () => POINT_IDS[0] });
  trip.origin.id = POINT_IDS[0];
  trip.destination.id = POINT_IDS[1];
  trip.name = `Viagem ${suffix}`;
  trip.origin.address = 'São Paulo';
  trip.destination.address = 'Campinas';
  trip.kmPerLiter = 12.5;
  trip.fuelPricePerLiterCents = 579;
  trip.expenses.tolls = 1234;
  trip.route = { status: 'manual', source: 'manual', distanceMeters: 98765, durationSeconds: null, geometry: null };
  return trip;
}

function memoryStorage(initial = null, behavior = {}) {
  let value = initial;
  return {
    getItem(key) { assert.equal(key, STORAGE_KEY); if (behavior.read) behavior.read(); return value; },
    setItem(key, next) { assert.equal(key, STORAGE_KEY); if (behavior.write) behavior.write(); value = String(next); },
    inspect() { return value; },
  };
}
function repoFor(storage) { return new LocalTripRepository({ storage: createLocalStorageAdapter(storage) }); }

 test('métodos são assíncronos e list retorna lista vazia quando a chave não existe', async () => {
  const repo = repoFor(memoryStorage());
  for (const value of [repo.list(), repo.getById(ID_A), repo.save(makeTrip()), repo.delete(ID_A)]) assert.equal(typeof value?.then, 'function');
  assert.deepEqual(await repo.list(), []);
});

test('salva, busca e atualiza sem duplicar, preservando IDs, datas e unidades', async () => {
  const storage = memoryStorage();
  const repo = repoFor(storage);
  const trip = makeTrip();
  const saved = await repo.save(trip);
  assert.deepEqual(saved, trip);
  assert.equal((await repo.getById(ID_A)).origin.id, POINT_IDS[0]);
  assert.equal(await repo.getById(ID_B), null);
  assert.equal((await repo.list()).length, 1);
  assert.equal((await repo.getById(ID_A)).createdAt, trip.createdAt);
  assert.equal((await repo.getById(ID_A)).route.distanceMeters, 98765);
  assert.equal((await repo.getById(ID_A)).kmPerLiter, 12.5);
  assert.equal((await repo.getById(ID_A)).fuelPricePerLiterCents, 579);
  const changed = { ...trip, name: 'Atualizada', revision: 1, updatedAt: '2026-02-03T04:05:06.000Z' };
  await repo.save(changed);
  assert.equal((await repo.list()).length, 1);
  assert.equal((await repo.getById(ID_A)).name, 'Atualizada');
  assert.equal(JSON.parse(storage.inspect())[0].name, 'Atualizada');
});

test('delete remove viagem existente e é inofensivo para ID inexistente', async () => {
  const repo = repoFor(memoryStorage());
  await repo.save(makeTrip());
  assert.equal(await repo.delete(ID_A), undefined);
  assert.deepEqual(await repo.list(), []);
  assert.equal(await repo.delete(ID_B), undefined);
});

test('lê registros legados e os devolve como modelo canônico', async () => {
  const legacy = toLegacyTrip(makeTrip());
  delete legacy.schemaVersion;
  const repo = repoFor(memoryStorage(JSON.stringify([legacy])));
  const [trip] = await repo.list();
  assert.equal(trip.id, ID_A);
  assert.equal(trip.origin.id, POINT_IDS[0]);
  assert.equal(trip.route.distanceMeters, 98765);
  assert.equal(trip.createdAt, '2026-01-02T03:04:05.000Z');
});

test('normaliza e persiste IDs e datas ausentes na primeira leitura', async () => {
  const legacy = toLegacyTrip(makeTrip());
  delete legacy.id;
  delete legacy.origin.id;
  delete legacy.destination.id;
  delete legacy.createdAt;
  delete legacy.updatedAt;
  let writes = 0;
  const storage = memoryStorage(JSON.stringify([legacy]), { write() { writes += 1; } });
  const repo = repoFor(storage);
  const [first] = await repo.list();
  const [second] = await repo.list();
  assert.equal(writes, 1);
  assert.equal(first.id, second.id);
  assert.equal(first.origin.id, second.origin.id);
  assert.equal(first.destination.id, second.destination.id);
  assert.equal(first.createdAt, second.createdAt);
  assert.equal(first.updatedAt, second.updatedAt);
  const persisted = JSON.parse(storage.inspect())[0];
  assert.equal(persisted.id, first.id);
  assert.equal(persisted.origin.id, first.origin.id);
  assert.equal(persisted.destination.id, first.destination.id);
  assert.equal(persisted.createdAt, first.createdAt);
  assert.equal(persisted.updatedAt, first.updatedAt);
});

test('normaliza stops, getById persiste e leituras seguintes mantêm identidade e dados', async () => {
  const legacy = toLegacyTrip(makeTrip());
  legacy.stops = [{ address: 'Jundiaí', location: null }];
  delete legacy.createdAt;
  let writes = 0;
  const storage = memoryStorage(JSON.stringify([legacy]), { write() { writes += 1; } });
  const repo = repoFor(storage);
  const trip = await repo.getById(ID_A);
  assert.ok(trip);
  assert.match(trip.stops[0].id, /^[0-9a-f-]{36}$/i);
  assert.equal(writes, 1);
  const again = await repo.getById(ID_A);
  assert.deepEqual(again, trip);
  assert.equal(writes, 1);
});

test('coleção normalizada não provoca gravações adicionais', async () => {
  let writes = 0;
  const storage = memoryStorage(JSON.stringify([toLegacyTrip(makeTrip())]), { write() { writes += 1; } });
  const repo = repoFor(storage);
  await repo.list();
  await repo.getById(ID_A);
  assert.equal(writes, 0);
});

test('falha ao gravar normalização rejeita a leitura com contexto e a fila se recupera', async () => {
  const legacy = toLegacyTrip(makeTrip());
  delete legacy.id;
  const raw = JSON.stringify([legacy]);
  let fail = true;
  const storage = memoryStorage(raw, { write() { if (fail) throw new Error('quota'); } });
  const repo = repoFor(storage);
  await assert.rejects(repo.list(), (error) => error instanceof TripRepositoryDataError
    && error.message.includes('normalização') && error.cause?.name === 'TripStorageError');
  assert.equal(storage.inspect(), raw);
  fail = false;
  const [trip] = await repo.list();
  assert.ok(trip.id);
  const persisted = JSON.parse(storage.inspect())[0];
  assert.equal((await repo.list())[0].id, persisted.id);
});

test('rejeita IDs inválidos existentes sem gerar substitutos', async () => {
  const legacy = toLegacyTrip(makeTrip());
  legacy.id = 'bad-id';
  const repo = repoFor(memoryStorage(JSON.stringify([legacy])));
  await assert.rejects(repo.list(), (error) => error instanceof TripRepositoryDataError && error.cause.message.includes('Identificador inválido'));
});

test('rejeita registros inválidos e não sobrescreve os dados armazenados', async () => {
  const invalid = { ...makeTrip(), passengers: 0 };
  const raw = JSON.stringify([toLegacyTrip(makeTrip())]);
  const storage = memoryStorage(raw);
  const repo = repoFor(storage);
  await assert.rejects(repo.save(invalid), TripRepositoryDataError);
  assert.equal(storage.inspect(), raw);
  const malformed = { ...toLegacyTrip(makeTrip()), expenses: null };
  const legacyNeedingNormalization = toLegacyTrip(makeTrip(ID_B));
  delete legacyNeedingNormalization.id;
  const initial = JSON.stringify([legacyNeedingNormalization, malformed]);
  let writes = 0;
  const badStorage = memoryStorage(initial, { write() { writes += 1; } });
  const badRepo = repoFor(badStorage);
  await assert.rejects(badRepo.list(), TripRepositoryDataError);
  assert.equal(writes, 0);
  assert.equal(badStorage.inspect(), initial);
});

test('rejeita IDs duplicados de viagem e pontos', async () => {
  const first = toLegacyTrip(makeTrip(ID_A));
  const duplicateTripId = toLegacyTrip(makeTrip(ID_A, 'duplicada'));
  await assert.rejects(repoFor(memoryStorage(JSON.stringify([first, duplicateTripId]))).list(), /duplicado/);
  const duplicatePoint = toLegacyTrip(makeTrip(ID_B));
  duplicatePoint.destination.id = duplicatePoint.origin.id;
  await assert.rejects(repoFor(memoryStorage(JSON.stringify([duplicatePoint]))).list(), TripRepositoryDataError);
});

test('propaga JSON corrompido e estrutura inesperada sem alterar os dados', async () => {
  const malformed = memoryStorage('{');
  await assert.rejects(repoFor(malformed).list(), (error) => error.name === 'TripStorageFormatError');
  const unexpected = memoryStorage(JSON.stringify({ trips: [] }));
  await assert.rejects(repoFor(unexpected).list(), (error) => error.name === 'TripStorageFormatError');
  assert.equal(unexpected.inspect(), JSON.stringify({ trips: [] }));
});

test('propaga falhas simuladas de leitura, escrita e remoção', async () => {
  const readFailure = repoFor(memoryStorage(null, { read() { throw new Error('offline read'); } }));
  await assert.rejects(readFailure.list(), (error) => error.name === 'TripStorageError' && error.cause.message === 'offline read');
  const failedWriteStorage = memoryStorage(null, { write() { throw new Error('quota'); } });
  await assert.rejects(repoFor(failedWriteStorage).save(makeTrip()), (error) => error.name === 'TripStorageError' && error.operation === 'gravar');
  const deleteStorage = memoryStorage(JSON.stringify([toLegacyTrip(makeTrip())]), { write() { throw new Error('remove blocked'); } });
  await assert.rejects(repoFor(deleteStorage).delete(ID_A), (error) => error.name === 'TripStorageError' && error.operation === 'gravar');
  assert.equal(JSON.parse(deleteStorage.inspect()).length, 1);
});

test('duas gravações próximas são serializadas e preservam ambas', async () => {
  const repo = repoFor(memoryStorage());
  const first = makeTrip(ID_A, 'A');
  const second = makeTrip(ID_B, 'B');
  const results = await Promise.all([repo.save(first), repo.save(second)]);
  assert.deepEqual(results.map((trip) => trip.id), [ID_A, ID_B]);
  assert.deepEqual((await repo.list()).map((trip) => trip.id), [ID_B, ID_A]);
});

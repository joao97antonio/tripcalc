import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrip } from '../../domain/trip.js';
import { createListTrips } from './list-trips.js';
import { createGetTrip } from './get-trip.js';
import { createSaveTrip } from './save-trip.js';
import { createDeleteTrip } from './delete-trip.js';

const TRIP_ID = '123e4567-e89b-42d3-a456-426614174000';
const ORIGIN_ID = '223e4567-e89b-42d3-a456-426614174000';
const DESTINATION_ID = '323e4567-e89b-42d3-a456-426614174000';
const TRIP = createTrip({ id: TRIP_ID, now: '2026-01-02T03:04:05.000Z', idFactory: (() => {
  const ids = [ORIGIN_ID, DESTINATION_ID];
  return () => ids.shift();
})() });

function mockRepository(overrides = {}) {
  const calls = { list: 0, getById: [], save: [], delete: [] };
  const repository = {
    list() { calls.list += 1; return overrides.list ? overrides.list() : Promise.resolve([]); },
    getById(id) { calls.getById.push(id); return overrides.getById ? overrides.getById(id) : Promise.resolve(null); },
    save(trip) { calls.save.push(trip); return overrides.save ? overrides.save(trip) : Promise.resolve(trip); },
    delete(id) { calls.delete.push(id); return overrides.delete ? overrides.delete(id) : Promise.resolve(); },
  };
  return { repository, calls };
}

test('ListTrips retorna a lista do repositório e chama list uma vez', async () => {
  const trips = [TRIP];
  const { repository, calls } = mockRepository({ list: () => Promise.resolve(trips) });
  assert.equal(await createListTrips({ tripRepository: repository })(), trips);
  assert.equal(calls.list, 1);
});

test('ListTrips propaga erros do repositório', async () => {
  const failure = new Error('falha ao listar');
  const { repository, calls } = mockRepository({ list: () => Promise.reject(failure) });
  await assert.rejects(createListTrips({ tripRepository: repository })(), (error) => error === failure);
  assert.equal(calls.list, 1);
});

test('GetTrip envia o ID, retorna o registro e preserva null', async () => {
  const { repository, calls } = mockRepository({ getById: (id) => Promise.resolve(id === TRIP_ID ? TRIP : null) });
  const getTrip = createGetTrip({ tripRepository: repository });
  assert.equal(await getTrip(TRIP_ID), TRIP);
  assert.equal(await getTrip('inexistente'), null);
  assert.deepEqual(calls.getById, [TRIP_ID, 'inexistente']);
});

test('GetTrip propaga erros do repositório', async () => {
  const failure = new Error('falha ao buscar');
  const { repository, calls } = mockRepository({ getById: () => Promise.reject(failure) });
  await assert.rejects(createGetTrip({ tripRepository: repository })(TRIP_ID), (error) => error === failure);
  assert.deepEqual(calls.getById, [TRIP_ID]);
});

test('SaveTrip valida, envia a viagem uma vez e retorna o registro persistido sem mudar metadados', async () => {
  const persisted = { ...TRIP, name: 'persistida' };
  const { repository, calls } = mockRepository({ save: () => Promise.resolve(persisted) });
  const result = await createSaveTrip({ tripRepository: repository })(TRIP);
  assert.equal(result, persisted);
  assert.equal(calls.save.length, 1);
  assert.equal(calls.save[0], TRIP);
  assert.equal(calls.save[0].createdAt, TRIP.createdAt);
  assert.equal(calls.save[0].updatedAt, TRIP.updatedAt);
  assert.equal(calls.save[0].revision, TRIP.revision);
});

test('SaveTrip rejeita viagem inválida sem chamar o repositório e propaga falhas de persistência', async () => {
  const { repository, calls } = mockRepository();
  const saveTrip = createSaveTrip({ tripRepository: repository });
  assert.throws(() => saveTrip({ ...TRIP, passengers: 0 }), /Viagem inválida/);
  assert.equal(calls.save.length, 0);

  const failure = new Error('falha ao salvar');
  const failing = mockRepository({ save: () => Promise.reject(failure) });
  await assert.rejects(createSaveTrip({ tripRepository: failing.repository })(TRIP), (error) => error === failure);
  assert.equal(failing.calls.save.length, 1);
});

test('DeleteTrip envia o ID, retorna a Promise do repositório e propaga erros', async () => {
  const { repository, calls } = mockRepository({ delete: () => Promise.resolve('removida') });
  const result = createDeleteTrip({ tripRepository: repository })(TRIP_ID);
  assert.equal(await result, 'removida');
  assert.deepEqual(calls.delete, [TRIP_ID]);

  const failure = new Error('falha ao excluir');
  const failing = mockRepository({ delete: () => Promise.reject(failure) });
  await assert.rejects(createDeleteTrip({ tripRepository: failing.repository })(TRIP_ID), (error) => error === failure);
  assert.deepEqual(failing.calls.delete, [TRIP_ID]);
});

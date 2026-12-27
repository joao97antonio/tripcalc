import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrip } from '../../domain/trip.js';
import { createLocalStorageAdapter, STORAGE_KEY } from '../../services/storage.js';
import { LocalTripRepository } from '../../repositories/local-trip-repository.js';
import { createListTrips } from './list-trips.js';
import { createGetTrip } from './get-trip.js';
import { createSaveTrip } from './save-trip.js';
import { createDeleteTrip } from './delete-trip.js';

const TRIP_ID = '123e4567-e89b-42d3-a456-426614174000';
const ORIGIN_ID = '223e4567-e89b-42d3-a456-426614174000';
const DESTINATION_ID = '323e4567-e89b-42d3-a456-426614174000';

function memoryStorage() {
  let value = null;
  return {
    getItem(key) { assert.equal(key, STORAGE_KEY); return value; },
    setItem(key, next) { assert.equal(key, STORAGE_KEY); value = String(next); },
  };
}

test('casos de uso integram com LocalTripRepository para salvar, listar, buscar e excluir', async () => {
  const tripRepository = new LocalTripRepository({ storage: createLocalStorageAdapter(memoryStorage()) });
  const listTrips = createListTrips({ tripRepository });
  const getTrip = createGetTrip({ tripRepository });
  const saveTrip = createSaveTrip({ tripRepository });
  const deleteTrip = createDeleteTrip({ tripRepository });
  const trip = createTrip({
    id: TRIP_ID,
    now: '2026-01-02T03:04:05.000Z',
    idFactory: (() => { const ids = [ORIGIN_ID, DESTINATION_ID]; return () => ids.shift(); })(),
  });
  trip.origin.address = 'São Paulo';
  trip.destination.address = 'Campinas';

  const persisted = await saveTrip(trip);
  assert.deepEqual(persisted, trip);
  assert.deepEqual(await listTrips(), [trip]);
  assert.deepEqual(await getTrip(TRIP_ID), trip);
  assert.equal(await getTrip('423e4567-e89b-42d3-a456-426614174000'), null);
  assert.equal(await deleteTrip(TRIP_ID), undefined);
  assert.deepEqual(await listTrips(), []);
});

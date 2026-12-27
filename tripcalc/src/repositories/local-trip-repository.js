import { assertTripRepository } from '../domain/contracts.js';
import { assertValidTrip } from '../domain/trip.js';
import { fromLegacyTrip, toLegacyTrip } from '../domain/legacy-trip-adapter.js';
import { createLocalStorageAdapter } from '../services/storage.js';

export class TripRepositoryDataError extends Error {
  constructor(message, { cause, index, id } = {}) {
    super(message, { cause });
    this.name = 'TripRepositoryDataError';
    if (index !== undefined) this.index = index;
    if (id !== undefined) this.id = id;
  }
}

export class LocalTripRepository {
  #storage;
  #tail = Promise.resolve();

  constructor({ storage = createLocalStorageAdapter() } = {}) {
    if (!storage || typeof storage.read !== 'function' || typeof storage.write !== 'function') {
      throw new TypeError('Adaptador de armazenamento inválido.');
    }
    this.#storage = storage;
    assertTripRepository(this);
  }

  list() {
    return this.#enqueue(() => this.#readCanonical());
  }

  getById(id) {
    return this.#enqueue(async () => (await this.#readCanonical()).find((trip) => trip.id === id) ?? null);
  }

  save(trip) {
    return this.#enqueue(async () => {
      try { assertValidTrip(trip); }
      catch (cause) { throw new TripRepositoryDataError('Não foi possível salvar uma viagem inválida.', { cause, id: trip?.id }); }
      const trips = await this.#readCanonical();
      const index = trips.findIndex((item) => item.id === trip.id);
      const persisted = structuredClone(trip);
      if (index < 0) trips.unshift(persisted);
      else trips[index] = persisted;
      this.#writeLegacy(trips);
      return structuredClone(persisted);
    });
  }

  delete(id) {
    return this.#enqueue(async () => {
      const trips = await this.#readCanonical();
      const filtered = trips.filter((trip) => trip.id !== id);
      if (filtered.length !== trips.length) this.#writeLegacy(filtered);
    });
  }

  #enqueue(operation) {
    const result = this.#tail.then(operation);
    this.#tail = result.catch(() => undefined);
    return result;
  }

  #readCanonical() {
    const records = this.#storage.read();
    if (!Array.isArray(records)) throw new TripRepositoryDataError('A estrutura armazenada de viagens deve ser uma lista.');
    const trips = records.map((record, index) => {
      try { return fromLegacyTrip(record); }
      catch (cause) { throw new TripRepositoryDataError(`Registro inválido na posição ${index}.`, { cause, index, id: record?.id }); }
    });
    const ids = new Set();
    for (let index = 0; index < trips.length; index += 1) {
      if (ids.has(trips[index].id)) {
        throw new TripRepositoryDataError(`Identificador de viagem duplicado: ${trips[index].id}.`, { index, id: trips[index].id });
      }
      ids.add(trips[index].id);
      const pointIds = new Set();
      for (const point of [trips[index].origin, ...trips[index].stops, trips[index].destination]) {
        if (pointIds.has(point.id)) {
          throw new TripRepositoryDataError(`Identificador de ponto duplicado: ${point.id}.`, { index, id: point.id });
        }
        pointIds.add(point.id);
      }
    }
    const normalized = trips.map((trip) => toLegacyTrip(trip));
    if (JSON.stringify(records) !== JSON.stringify(normalized)) {
      try { this.#storage.write(normalized); }
      catch (cause) {
        throw new TripRepositoryDataError('Não foi possível persistir a normalização dos registros legados.', { cause });
      }
    }
    return trips;
  }

  #writeLegacy(trips) {
    this.#storage.write(trips.map((trip) => toLegacyTrip(trip)));
  }
}

assertTripRepository(LocalTripRepository.prototype);

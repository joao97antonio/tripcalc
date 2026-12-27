import { assertTripRepository } from '../../domain/contracts.js';

export function createDeleteTrip({ tripRepository }) {
  const repository = assertTripRepository(tripRepository);
  return (id) => repository.delete(id);
}

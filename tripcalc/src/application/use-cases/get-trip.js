import { assertTripRepository } from '../../domain/contracts.js';

export function createGetTrip({ tripRepository }) {
  const repository = assertTripRepository(tripRepository);
  return (id) => repository.getById(id);
}

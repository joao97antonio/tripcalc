import { assertTripRepository } from '../../domain/contracts.js';

export function createListTrips({ tripRepository }) {
  const repository = assertTripRepository(tripRepository);
  return () => repository.list();
}

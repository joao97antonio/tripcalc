import { assertTripRepository } from '../../domain/contracts.js';
import { assertValidTrip } from '../../domain/trip.js';

export function createSaveTrip({ tripRepository }) {
  const repository = assertTripRepository(tripRepository);
  return (trip) => {
    assertValidTrip(trip);
    return repository.save(trip);
  };
}

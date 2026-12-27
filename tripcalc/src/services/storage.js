const STORAGE_KEY = 'tripcalc.saved-trips.v1';

export function listTrips() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

export function saveTrip(trip) {
  const trips = listTrips();
  const saved = { ...trip, id: trip.id ?? crypto.randomUUID(), updatedAt: new Date().toISOString() };
  const index = trips.findIndex((item) => item.id === saved.id);
  if (index >= 0) trips[index] = saved; else trips.unshift(saved);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
  return saved;
}

export function deleteTrip(id) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(listTrips().filter((trip) => trip.id !== id)));
}

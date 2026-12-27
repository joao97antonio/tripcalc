export const ROUTE_STATUS = Object.freeze({
  NOT_CALCULATED: 'not_calculated',
  VALID: 'valid',
  STALE: 'stale',
  FAILED: 'failed',
  MANUAL: 'manual',
});

const ROUTE_EVENTS = Object.freeze({
  POINTS_CHANGED: 'points_changed',
  CALCULATION_SUCCEEDED: 'calculation_succeeded',
  CALCULATION_FAILED: 'calculation_failed',
  MANUAL_DISTANCE_SET: 'manual_distance_set',
  CLEARED: 'cleared',
});

export function transitionRouteStatus(current, event) {
  if (!Object.values(ROUTE_STATUS).includes(current)) {
    throw new RangeError(`Estado de rota inválido: ${current}.`);
  }
  if (!Object.values(ROUTE_EVENTS).includes(event)) {
    throw new RangeError(`Evento de rota inválido: ${event}.`);
  }

  if (event === ROUTE_EVENTS.CALCULATION_SUCCEEDED) return ROUTE_STATUS.VALID;
  if (event === ROUTE_EVENTS.CALCULATION_FAILED) return ROUTE_STATUS.FAILED;
  if (event === ROUTE_EVENTS.MANUAL_DISTANCE_SET) return ROUTE_STATUS.MANUAL;
  if (event === ROUTE_EVENTS.CLEARED) return ROUTE_STATUS.NOT_CALCULATED;
  if (current === ROUTE_STATUS.VALID || current === ROUTE_STATUS.FAILED) return ROUTE_STATUS.STALE;
  return current;
}

export const ROUTE_EVENT = ROUTE_EVENTS;

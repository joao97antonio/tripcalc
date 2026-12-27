export function reaisToCents(value) {
  const amount = numericValue(value);
  if (!Number.isFinite(amount) || amount < 0) throw new RangeError('Valor monetário inválido.');
  // Arredonda para o centavo mais próximo; empates vão para cima (Math.round).
  // Number.EPSILON compensa erros binários usuais, como 1.005 * 100.
  const cents = Math.round((amount + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(cents)) throw new RangeError('Valor monetário fora do limite suportado.');
  return cents;
}

export function centsToReais(cents) {
  if (!Number.isSafeInteger(cents) || cents < 0) throw new RangeError('Centavos devem ser um inteiro não negativo.');
  return cents / 100;
}

export function kilometersToMeters(kilometers) {
  const value = numericValue(kilometers);
  if (!Number.isFinite(value) || value < 0) throw new RangeError('Distância inválida.');
  const meters = Math.round((value + Number.EPSILON) * 1000);
  if (!Number.isSafeInteger(meters)) throw new RangeError('Distância fora do limite suportado.');
  return meters;
}

export function metersToKilometers(meters) {
  if (!Number.isSafeInteger(meters) || meters < 0) throw new RangeError('Metros devem ser um inteiro não negativo.');
  return meters / 1000;
}

export function secondsToDuration(seconds) {
  const value = numericValue(seconds);
  if (!Number.isFinite(value) || value < 0) throw new RangeError('Duração inválida.');
  const duration = Math.round(value);
  if (!Number.isSafeInteger(duration)) throw new RangeError('Duração fora do limite suportado.');
  return duration;
}

function numericValue(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '') return Number(value);
  return NaN;
}

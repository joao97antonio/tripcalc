export function calculateFuel(distanceKm, kmPerLiter, pricePerLiter) {
  const distance = Number(distanceKm);
  const consumption = Number(kmPerLiter);
  const price = Number(pricePerLiter);
  if (![distance, consumption, price].every(Number.isFinite) || distance < 0 || consumption <= 0 || price < 0) {
    throw new RangeError('Informe distância e preço válidos e consumo maior que zero.');
  }
  const liters = distance / consumption;
  return { liters, cost: liters * price };
}

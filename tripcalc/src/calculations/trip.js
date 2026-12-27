import { calculateFuel } from './fuel.js';
import { sumExpenses } from './expenses.js';

export function calculateTrip({ distanceKm, kmPerLiter, pricePerLiter, passengers, expenses }) {
  const people = Number(passengers);
  if (!Number.isInteger(people) || people < 1) throw new RangeError('A quantidade de passageiros deve ser pelo menos 1.');
  const fuel = calculateFuel(distanceKm, kmPerLiter, pricePerLiter);
  const extras = sumExpenses(expenses);
  const total = fuel.cost + extras;
  return { liters: fuel.liters, fuelCost: fuel.cost, extras, total, perPerson: total / people };
}

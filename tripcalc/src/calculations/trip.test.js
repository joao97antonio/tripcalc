import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFuel } from './fuel.js';
import { sumExpenses } from './expenses.js';
import { calculateTrip } from './trip.js';

test('calcula litros e combustível', () => {
  assert.deepEqual(calculateFuel(600, 12, 5.8), { liters: 50, cost: 290 });
});

test('soma despesas ausentes como zero', () => {
  assert.equal(sumExpenses({ tolls: 35, food: 70 }), 105);
});

test('calcula total e divisão por passageiro', () => {
  const result = calculateTrip({ distanceKm: 600, kmPerLiter: 12, pricePerLiter: 5.8, passengers: 2, expenses: { tolls: 35, food: 70 } });
  assert.equal(result.total, 395);
  assert.equal(result.perPerson, 197.5);
});

test('rejeita consumo zero, números inválidos e distância negativa', () => {
  assert.throws(() => calculateFuel(100, 0, 5), RangeError);
  assert.throws(() => calculateFuel('x', 10, 5), RangeError);
  assert.throws(() => calculateFuel(-2, 10, 5), RangeError);
  assert.throws(() => sumExpenses({ tolls: -1 }), RangeError);
});

test('rejeita divisão por zero e passageiros não inteiros', () => {
  const input = { distanceKm: 100, kmPerLiter: 10, pricePerLiter: 5, passengers: 0, expenses: {} };
  assert.throws(() => calculateTrip(input), RangeError);
  assert.throws(() => calculateTrip({ ...input, passengers: 1.5 }), RangeError);
});

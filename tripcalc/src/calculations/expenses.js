export const EXPENSE_TYPES = [
  ['tolls', 'Pedágios'], ['food', 'Alimentação'], ['lodging', 'Hospedagem'],
  ['parking', 'Estacionamento'], ['other', 'Outros custos'],
];

export function sumExpenses(expenses = {}) {
  return EXPENSE_TYPES.reduce((sum, [key]) => {
    const value = Number(expenses[key] ?? 0);
    if (!Number.isFinite(value) || value < 0) throw new RangeError(`Valor inválido em ${key}.`);
    return sum + value;
  }, 0);
}

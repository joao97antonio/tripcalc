/**
 * TripRepository (contrato assíncrono para adaptadores local e REST)
 * - list(): Promise<Trip[]>
 * - getById(id: string): Promise<Trip | null>
 * - save(trip: Trip): Promise<Trip> — cria/atualiza sem trocar o id estável.
 * - delete(id: string): Promise<void>
 *
 * Implementações devem retornar o modelo canônico validado e propagar falhas
 * como rejeições. A camada de aplicação não deve conhecer LocalStorage, fetch,
 * HTTP ou componentes visuais. Esta verificação confere apenas a estrutura
 * síncrona do adaptador; adaptadores e testes de integração devem garantir que
 * os métodos retornem Promises e dados válidos.
 */
export const TRIP_REPOSITORY_METHODS = Object.freeze(['list', 'getById', 'save', 'delete']);

export function assertTripRepository(repository) {
  if (!repository || typeof repository !== 'object') throw new TypeError('Repositório de viagens inválido.');
  const missing = TRIP_REPOSITORY_METHODS.filter((method) => typeof repository[method] !== 'function');
  if (missing.length) throw new TypeError(`Contrato TripRepository incompleto: ${missing.join(', ')}.`);
  return repository;
}

export const STORAGE_KEY = 'tripcalc.saved-trips.v1';

function storageError(operation, cause) {
  const error = new Error(`Falha ao ${operation} as viagens no armazenamento local.`, { cause });
  error.name = 'TripStorageError';
  error.operation = operation;
  return error;
}

// Adaptador de baixo nível. Conversão de domínio e regras de viagens ficam no repositório.
export function createLocalStorageAdapter(storage) {
  if (storage === undefined) {
    try { storage = globalThis.localStorage; }
    catch (cause) { throw storageError('acessar', cause); }
  }
  if (!storage) throw storageError('acessar', new Error('LocalStorage não está disponível.'));
  return Object.freeze({
    read() {
      try {
        const serialized = storage.getItem(STORAGE_KEY);
        if (serialized === null) return [];
        let value;
        try { value = JSON.parse(serialized); }
        catch (cause) {
          const error = new Error('JSON inválido na chave de viagens.', { cause });
          error.name = 'TripStorageFormatError';
          error.key = STORAGE_KEY;
          throw error;
        }
        if (!Array.isArray(value)) {
          const error = new TypeError('A estrutura armazenada de viagens deve ser uma lista.');
          error.name = 'TripStorageFormatError';
          error.key = STORAGE_KEY;
          throw error;
        }
        return value;
      } catch (cause) {
        if (cause?.name === 'TripStorageFormatError') throw cause;
        throw storageError('ler', cause);
      }
    },
    write(trips) {
      try { storage.setItem(STORAGE_KEY, JSON.stringify(trips)); }
      catch (cause) { throw storageError('gravar', cause); }
    },
  });
}

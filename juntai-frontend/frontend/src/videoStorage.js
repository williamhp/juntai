import { getAccountDatabaseName } from './accountStorage';

const databaseName = 'juntai-video-library';
const storeName = 'videos';

function getVideoStorageError(error, fallbackMessage) {
  if (error?.name === 'QuotaExceededError') {
    return new Error('Não há espaço suficiente neste navegador para salvar esse vídeo.');
  }
  return error || new Error(fallbackMessage);
}

function openVideoDatabase() {
  if (!globalThis.indexedDB) {
    return Promise.reject(new Error('Este navegador não oferece suporte para salvar vídeos.'));
  }

  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(getAccountDatabaseName(databaseName), 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Não foi possível abrir o armazenamento de vídeos.'));
    request.onblocked = () => reject(new Error('O armazenamento de vídeos está ocupado. Feche outras abas e tente novamente.'));
  });
}

export async function saveVideoFile(id, file) {
  const database = await openVideoDatabase();
  const transaction = database.transaction(storeName, 'readwrite');

  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      const error = getVideoStorageError(transaction.error, 'Não foi possível salvar o arquivo de vídeo.');
      database.close();
      reject(error);
    };
    transaction.onabort = () => {
      const error = getVideoStorageError(transaction.error, 'O salvamento do vídeo foi cancelado.');
      database.close();
      reject(error);
    };
    try {
      transaction.objectStore(storeName).put({ id, blob: file, name: file.name });
    } catch (writeError) {
      database.close();
      reject(getVideoStorageError(writeError, 'Não foi possível salvar o arquivo de vídeo.'));
    }
  });
}

export async function getVideoFile(id) {
  const database = await openVideoDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly');
    const request = transaction.objectStore(storeName).get(id);

    request.onsuccess = () => resolve(request.result?.blob || null);
    request.onerror = () => reject(request.error || new Error('Não foi possível carregar o arquivo de vídeo.'));
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('Não foi possível carregar o arquivo de vídeo.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('O carregamento do vídeo foi cancelado.'));
    };
  });
}

export async function deleteVideoFile(id) {
  const database = await openVideoDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    transaction.objectStore(storeName).delete(id);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      const error = transaction.error || new Error('Não foi possível remover o arquivo de vídeo.');
      database.close();
      reject(error);
    };
    transaction.onabort = () => {
      const error = transaction.error || new Error('A remoção do vídeo foi cancelada.');
      database.close();
      reject(error);
    };
  });
}

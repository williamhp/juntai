import { getAccountDatabaseName } from './accountStorage';

const databaseName = 'juntai-music-library';
const storeName = 'audio';

function openMusicDatabase() {
  if (!globalThis.indexedDB) {
    return Promise.reject(new Error('Este navegador não oferece suporte para salvar músicas.'));
  }

  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(getAccountDatabaseName(databaseName), 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Não foi possível abrir o armazenamento de músicas.'));
    request.onblocked = () => reject(new Error('O armazenamento de músicas está ocupado. Feche outras abas e tente novamente.'));
  });
}

export async function saveMusicFile(id, file) {
  const database = await openMusicDatabase();
  const transaction = database.transaction(storeName, 'readwrite');

  return new Promise((resolve, reject) => {
    transaction.objectStore(storeName).put({ id, blob: file, name: file.name });
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      const error = transaction.error || new Error('Não foi possível salvar o arquivo de áudio.');
      database.close();
      reject(error);
    };
    transaction.onabort = () => {
      const error = transaction.error || new Error('O salvamento do arquivo de áudio foi cancelado.');
      database.close();
      reject(error);
    };
  });
}

export async function getMusicFile(id) {
  const database = await openMusicDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly');
    const request = transaction.objectStore(storeName).get(id);

    request.onsuccess = () => resolve(request.result?.blob || null);
    request.onerror = () => reject(request.error || new Error('Não foi possível carregar o arquivo de áudio.'));
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('Não foi possível carregar o arquivo de áudio.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('O carregamento do arquivo de áudio foi cancelado.'));
    };
  });
}

export async function deleteMusicFile(id) {
  const database = await openMusicDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    transaction.objectStore(storeName).delete(id);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      const error = transaction.error || new Error('Não foi possível remover o arquivo de áudio.');
      database.close();
      reject(error);
    };
    transaction.onabort = () => {
      const error = transaction.error || new Error('A remoção do arquivo de áudio foi cancelada.');
      database.close();
      reject(error);
    };
  });
}

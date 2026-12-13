import { getAccountDatabaseName } from './accountStorage';

const databaseName = 'juntai-feed-media';
const storeName = 'attachments';

function openFeedMediaDatabase(accountId) {
  if (!globalThis.indexedDB) {
    return Promise.reject(new Error('Este navegador não oferece suporte para anexos no Feed.'));
  }

  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(getAccountDatabaseName(databaseName, accountId), 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) {
        request.result.createObjectStore(storeName, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Não foi possível abrir os anexos do Feed.'));
    request.onblocked = () => reject(new Error('O armazenamento do Feed está ocupado. Feche outras abas e tente novamente.'));
  });
}

export async function saveFeedMedia(id, file, accountId) {
  const database = await openFeedMediaDatabase(accountId);

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    transaction.objectStore(storeName).put({ id, blob: file });
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      const error = transaction.error || new Error('Não foi possível salvar o anexo.');
      database.close();
      reject(error);
    };
    transaction.onabort = () => {
      const error = transaction.error || new Error('O salvamento do anexo foi cancelado.');
      database.close();
      reject(error);
    };
  });
}

export async function getFeedMedia(id, accountId) {
  const database = await openFeedMediaDatabase(accountId);

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly');
    const request = transaction.objectStore(storeName).get(id);
    let blob = null;
    request.onsuccess = () => {
      blob = request.result?.blob || null;
    };
    request.onerror = () => {
      database.close();
      reject(request.error || new Error('Não foi possível carregar o anexo.'));
    };
    transaction.oncomplete = () => {
      database.close();
      resolve(blob);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('Não foi possível carregar o anexo.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('O carregamento do anexo foi cancelado.'));
    };
  });
}

export async function deleteFeedMedia(id, accountId) {
  const database = await openFeedMediaDatabase(accountId);

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    transaction.objectStore(storeName).delete(id);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      const error = transaction.error || new Error('Não foi possível remover o anexo.');
      database.close();
      reject(error);
    };
    transaction.onabort = () => {
      const error = transaction.error || new Error('A remoção do anexo foi cancelada.');
      database.close();
      reject(error);
    };
  });
}

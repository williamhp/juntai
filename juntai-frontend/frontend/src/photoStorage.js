import { getAccountDatabaseName } from './accountStorage';

const databaseName = 'juntai-photo-library';
const storeName = 'photos';

function openPhotoDatabase() {
  if (!globalThis.indexedDB) {
    return Promise.reject(new Error('Este navegador não oferece suporte para salvar fotos.'));
  }

  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(getAccountDatabaseName(databaseName), 1);

    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(storeName, { keyPath: 'id' });
      store.createIndex('albumId', 'albumId', { unique: false });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Não foi possível abrir o armazenamento de fotos.'));
    request.onblocked = () => reject(new Error('O armazenamento de fotos está ocupado. Feche outras abas e tente novamente.'));
  });
}

export async function saveAlbumPhoto(albumId, file) {
  const database = await openPhotoDatabase();
  const photo = {
    id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`,
    albumId,
    name: file.name,
    blob: file,
    createdAt: Date.now(),
  };

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    transaction.objectStore(storeName).add(photo);
    transaction.oncomplete = () => {
      database.close();
      resolve(photo);
    };
    transaction.onerror = () => {
      const error = transaction.error || new Error('Não foi possível salvar a foto.');
      database.close();
      reject(error);
    };
    transaction.onabort = () => {
      const error = transaction.error || new Error('O salvamento da foto foi cancelado.');
      database.close();
      reject(error);
    };
  });
}

function readPhotos(createRequest) {
  return openPhotoDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly');
    const request = createRequest(transaction.objectStore(storeName));

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Não foi possível carregar as fotos.'));
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('Não foi possível carregar as fotos.'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('O carregamento das fotos foi cancelado.'));
    };
  }));
}

export function getAlbumPhotos(albumId) {
  return readPhotos((store) => store.index('albumId').getAll(albumId));
}

export function getAllAlbumPhotos() {
  return readPhotos((store) => store.getAll());
}

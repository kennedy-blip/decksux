const DATABASE_NAME = 'deck-forge-v1';
const DATABASE_VERSION = 1;
const STORES = [
  ['decks', { keyPath: 'id' }],
  ['slides', { keyPath: 'id' }],
  ['assets', { keyPath: 'id' }],
  ['polls', { keyPath: 'id' }],
  ['settings', { keyPath: 'key' }]
];

function openDatabase() {
  if (!('indexedDB' in globalThis)) {
    return Promise.reject(new Error('IndexedDB is unavailable; local persistence cannot start.'));
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      for (const [name, options] of STORES) {
        if (!database.objectStoreNames.contains(name)) database.createObjectStore(name, options);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open the local deck vault.'));
  });
}

async function transaction(storeNames, mode, action) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    let tx;
    let request;
    try {
      tx = database.transaction(storeNames, mode);
      request = action(tx);
    } catch (error) {
      database.close();
      reject(error);
      return;
    }
    tx.oncomplete = () => {
      database.close();
      resolve(request?.result);
    };
    tx.onerror = () => {
      database.close();
      reject(tx.error ?? new Error('The deck vault transaction failed.'));
    };
    tx.onabort = () => {
      database.close();
      reject(tx.error ?? new Error('The deck vault transaction was aborted.'));
    };
  });
}

export const vault = {
  get(store, key) {
    return transaction([store], 'readonly', (tx) => tx.objectStore(store).get(key));
  },
  put(store, value) {
    return transaction([store], 'readwrite', (tx) => tx.objectStore(store).put(value));
  },
  getAll(store) {
    return transaction([store], 'readonly', (tx) => tx.objectStore(store).getAll());
  },
  putDeck(deck) {
    return transaction(['decks', 'slides'], 'readwrite', (tx) => {
      tx.objectStore('decks').put(deck);
      tx.objectStore('slides').clear();
      for (const slide of deck.slides) tx.objectStore('slides').put(slide);
    });
  }
};

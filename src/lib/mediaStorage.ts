// IndexedDB storage for local audio recordings and video attachments
const DB_NAME = 'nexus_media_db';
const STORE_NAME = 'media_files';
const DB_VERSION = 1;

interface StoredMediaItem {
  id: string;
  blob: Blob;
  mimeType: string;
  name: string;
  timestamp: number;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// In-memory cache for ObjectURLs to prevent recreating them continuously
const objectUrlCache = new Map<string, string>();

export async function saveMediaItem(id: string, blob: Blob, mimeType: string, name: string): Promise<string> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const item: StoredMediaItem = {
        id,
        blob,
        mimeType,
        name,
        timestamp: Date.now()
      };
      const req = store.put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });

    const url = URL.createObjectURL(blob);
    objectUrlCache.set(id, url);
    return url;
  } catch (e) {
    console.warn('Falling back to memory URL for media:', e);
    const url = URL.createObjectURL(blob);
    objectUrlCache.set(id, url);
    return url;
  }
}

export async function getMediaUrl(id: string): Promise<string | null> {
  if (objectUrlCache.has(id)) {
    return objectUrlCache.get(id) || null;
  }
  try {
    const db = await openDB();
    const item = await new Promise<StoredMediaItem | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });

    if (item && item.blob) {
      const url = URL.createObjectURL(item.blob);
      objectUrlCache.set(id, url);
      return url;
    }
    return null;
  } catch {
    return null;
  }
}

export async function deleteMediaItem(id: string): Promise<void> {
  if (objectUrlCache.has(id)) {
    URL.revokeObjectURL(objectUrlCache.get(id)!);
    objectUrlCache.delete(id);
  }
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.error('Failed to delete media item:', e);
  }
}

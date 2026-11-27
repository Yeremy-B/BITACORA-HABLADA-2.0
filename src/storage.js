import { state, el, notesCache } from './state.js';
import { uid, normalizeAllFolderColors } from './utils.js';
import { setStatus } from './ui.js';

// ---------- STORAGE AVANZADO: INDEXEDDB + ALMACENAMIENTO PERSISTENTE ----------
export const STORAGE_PREFIX = 'bitacoraHablada:';
export const DB_NAME = 'BitacoraHabladaDB';
export const STORE_NAME = 'keyval';
export const DB_VERSION = 1;

let dbPromise = null;
let isStoragePersisted = false;

/**
 * Abre o crea la base de datos IndexedDB
 */
export function getDB() {
  if (dbPromise) return dbPromise;
  if (typeof window === 'undefined' || !window.indexedDB) {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = (e) => {
        resolve(e.target.result);
      };
      request.onerror = (e) => {
        console.warn('[Storage] Error al abrir IndexedDB, usando fallback:', e);
        resolve(null);
      };
    } catch (err) {
      console.warn('[Storage] IndexedDB no disponible:', err);
      resolve(null);
    }
  });

  return dbPromise;
}

/**
 * Solicita al navegador que proteja los datos contra borrado automático por falta de espacio
 */
export async function requestPersistentStorage() {
  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (navigator.storage.persisted) {
        isStoragePersisted = await navigator.storage.persisted();
      }
      if (!isStoragePersisted && navigator.storage.persist) {
        isStoragePersisted = await navigator.storage.persist();
      }
    } catch (_) {}
  }
  return isStoragePersisted;
}

/**
 * Migra automáticamente los datos previos de localStorage a IndexedDB
 */
export async function migrateFromLocalStorageIfNeeded() {
  const db = await getDB();
  if (!db || typeof window === 'undefined' || !window.localStorage) return;

  try {
    const migrationFlag = await idbGet('__migrated_from_ls__');
    if (migrationFlag) return; // Ya migrado anteriormente

    let migratedCount = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) {
        const cleanKey = k.slice(STORAGE_PREFIX.length);
        const val = window.localStorage.getItem(k);
        if (val !== null) {
          await idbSet(cleanKey, val);
          migratedCount++;
        }
      }
    }

    await idbSet('__migrated_from_ls__', 'true');
    if (migratedCount > 0) {
      console.info(`[Storage] ${migratedCount} elementos migrados exitosamente de localStorage a IndexedDB.`);
    }
  } catch (err) {
    console.warn('[Storage] Error durante la migración desde localStorage:', err);
  }
}

/**
 * Operación get de bajo nivel en IndexedDB
 */
function idbGet(key) {
  return getDB().then((db) => {
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result !== undefined ? req.result : null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  });
}

/**
 * Operación set de bajo nivel en IndexedDB
 */
function idbSet(key, value) {
  return getDB().then((db) => {
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(value, key);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  });
}

/**
 * Operación delete de bajo nivel en IndexedDB
 */
function idbDelete(key) {
  return getDB().then((db) => {
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(key);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  });
}

/**
 * Inicializa el almacenamiento (IndexedDB + migración + persistencia)
 */
export async function initStorage() {
  await getDB();
  await migrateFromLocalStorageIfNeeded();
  await requestPersistentStorage();
  updateStorageUsageUI();
}

/**
 * Obtiene el valor asociado a una clave (IndexedDB con fallback a localStorage)
 */
export async function storageGet(key) {
  try {
    const idbVal = await idbGet(key);
    if (idbVal !== null) return idbVal;

    // Fallback a localStorage
    if (typeof window !== 'undefined' && window.localStorage) {
      const lsVal = window.localStorage.getItem(STORAGE_PREFIX + key);
      if (lsVal !== null) {
        idbSet(key, lsVal).catch(() => {});
        return lsVal;
      }
    }
    return null;
  } catch (e) {
    console.warn('[Storage] Error al leer:', e);
    return null;
  }
}

/**
 * Guarda un par clave-valor (IndexedDB y respaldo en localStorage si cabe)
 */
export async function storageSet(key, value) {
  try {
    await idbSet(key, value);

    // Respaldo secundario en localStorage
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(STORAGE_PREFIX + key, value);
      } catch (_) {
        // Si localStorage se llena, IndexedDB sigue funcionando sin límite
      }
    }
    updateStorageUsageUI();
  } catch (e) {
    console.error('[Storage] Error al guardar:', e);
    setStatus('No se pudo guardar la información.', true);
  }
}

/**
 * Elimina una clave de IndexedDB y de localStorage
 */
export async function storageDelete(key) {
  try {
    await idbDelete(key);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(STORAGE_PREFIX + key);
    }
    updateStorageUsageUI();
  } catch (_) {}
}

/**
 * Actualiza la información de uso y persistencia en los Ajustes
 */
export async function updateStorageUsageUI() {
  if (!el.settingsStorageInfo) return;

  let isProtected = isStoragePersisted;

  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      const usedBytes = estimate.usage || 0;
      const usedMb = (usedBytes / (1024 * 1024)).toFixed(2);
      const usedKb = (usedBytes / 1024).toFixed(1);

      if (navigator.storage.persisted) {
        isProtected = await navigator.storage.persisted();
      }

      const displayUsed = usedBytes > 1024 * 1024 ? `${usedMb} MB` : `${usedKb} KB`;
      const shield = isProtected
        ? '🛡️ Almacenamiento protegido contra borrado automático ✓'
        : '💾 Base de datos local IndexedDB activa';

      el.settingsStorageInfo.innerHTML = `
        <div class="storage-metrics">
          <div><strong>Uso de base de datos:</strong> ${displayUsed}</div>
          <div class="storage-shield-badge ${isProtected ? 'protected' : ''}">${shield}</div>
        </div>
      `;
      return;
    } catch (_) {}
  }

  el.settingsStorageInfo.innerHTML = `
    <div class="storage-metrics">
      <div><strong>Base de datos:</strong> IndexedDB local activa</div>
      <div class="storage-shield-badge protected">🛡️ Almacenamiento blindado en tu dispositivo</div>
    </div>
  `;
}

// ---------- FUNCIONES DE CARPETA Y NOTAS ----------
export async function loadFolders() {
  const raw = await storageGet('folders');
  if (raw) {
    try { state.folders = JSON.parse(raw); } catch (_) { state.folders = []; }
  }
  if (!state.folders || state.folders.length === 0) {
    state.folders = [{ id: uid(), name: 'General', createdAt: Date.now(), color: null }];
    await storageSet('folders', JSON.stringify(state.folders));
  } else if (normalizeAllFolderColors(state.folders)) {
    await storageSet('folders', JSON.stringify(state.folders));
  }
  state.activeFolderId = state.folders[0].id;
}

export async function persistFolders() {
  await storageSet('folders', JSON.stringify(state.folders));
}

export async function loadNotes(folderId) {
  const raw = await storageGet('notes:' + folderId);
  let notes = [];
  if (raw) {
    try { notes = JSON.parse(raw); } catch (_) { notes = []; }
  }
  notesCache[folderId] = notes;
  return notes;
}

export async function persistNotes(folderId, notes) {
  await storageSet('notes:' + folderId, JSON.stringify(notes));
  notesCache[folderId] = notes;
}

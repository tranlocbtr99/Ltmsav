import { SavingsPetSpecies } from '../types';
import { PetStageId } from './petEngine';

const DB_NAME = 'ltmsav_pet_models_v1';
const DB_VERSION = 1;
const STORE_NAME = 'models';

export const GLB_MAGIC_UINT32_LE = 0x46546c67; // 'glTF'
export const GLB_CHUNK_JSON_LE = 0x4e4f534a; // 'JSON'
export const MAX_CUSTOM_GLB_BYTES = 25 * 1024 * 1024; // 25 MB

export interface CustomPetModelRecord {
  key: string;
  species: SavingsPetSpecies;
  stageId: PetStageId;
  fileName: string;
  sizeBytes: number;
  updatedAt: string;
  data: ArrayBuffer;
}

export type CustomPetModelMeta = Omit<CustomPetModelRecord, 'data'>;

export function makePetModelKey(species: SavingsPetSpecies, stageId: PetStageId): string {
  return `${species}_${stageId}`;
}

/**
 * Validates binary glTF 2.0 (.glb) header:
 * - Magic bytes 0x46546C67 ('glTF', little-endian)
 * - Version === 2
 * - Total byte length fits declared length and (>= 20 bytes) first chunk is JSON and fits in file
 */
export function isValidGlbBytes(bytes: Uint8Array): boolean {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 12) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== GLB_MAGIC_UINT32_LE) return false;
  const version = view.getUint32(4, true);
  if (version !== 2) return false;
  const declaredLength = view.getUint32(8, true);
  if (declaredLength < 12 || declaredLength > bytes.byteLength) return false;

  if (bytes.byteLength >= 20) {
    const chunk0Length = view.getUint32(12, true);
    const chunk0Type = view.getUint32(16, true);
    if (chunk0Type !== GLB_CHUNK_JSON_LE) return false;
    if (chunk0Length === 0 || 20 + chunk0Length > declaredLength) return false;
  }

  return true;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openModelDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('Trình duyệt không hỗ trợ IndexedDB để lưu mô hình 3D ngoại tuyến.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Không thể mở kho mô hình 3D IndexedDB.'));
  });
}

function toMeta(record: CustomPetModelRecord): CustomPetModelMeta {
  return {
    key: record.key,
    species: record.species,
    stageId: record.stageId,
    fileName: record.fileName,
    sizeBytes: record.sizeBytes,
    updatedAt: record.updatedAt,
  };
}

export async function saveCustomPetModel(
  species: SavingsPetSpecies,
  stageId: PetStageId,
  fileName: string,
  buffer: ArrayBuffer
): Promise<CustomPetModelMeta> {
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength === 0) {
    throw new Error('Tệp mô hình .glb rỗng.');
  }
  if (bytes.byteLength > MAX_CUSTOM_GLB_BYTES) {
    throw new Error('Kích thước tệp vượt quá giới hạn 25 MB.');
  }
  if (!isValidGlbBytes(bytes)) {
    throw new Error('Tệp không phải định dạng nhị phân glTF 2.0 (.glb) hợp lệ.');
  }

  const record: CustomPetModelRecord = {
    key: makePetModelKey(species, stageId),
    species,
    stageId,
    fileName: fileName.trim() || `${species}-${stageId}.glb`,
    sizeBytes: bytes.byteLength,
    updatedAt: new Date().toISOString(),
    data: buffer.slice(0),
  };

  const db = await openModelDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Không thể lưu mô hình .glb vào IndexedDB.'));
      tx.onabort = () => reject(tx.error ?? new Error('Giao dịch lưu mô hình .glb đã bị hủy.'));
    });
    return toMeta(record);
  } finally {
    db.close();
  }
}

export async function getCustomPetModel(
  species: SavingsPetSpecies,
  stageId: PetStageId
): Promise<CustomPetModelRecord | null> {
  if (!hasIndexedDb()) return null;
  let db: IDBDatabase | null = null;
  try {
    db = await openModelDb();
    const key = makePetModelKey(species, stageId);
    const result = await new Promise<CustomPetModelRecord | undefined>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result as CustomPetModelRecord | undefined);
      req.onerror = () => reject(req.error ?? new Error('Không thể đọc mô hình .glb.'));
    });
    if (!result || !(result.data instanceof ArrayBuffer)) return null;
    if (!isValidGlbBytes(new Uint8Array(result.data))) return null;
    return result;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function listCustomPetModels(): Promise<CustomPetModelMeta[]> {
  if (!hasIndexedDb()) return [];
  let db: IDBDatabase | null = null;
  try {
    db = await openModelDb();
    const records = await new Promise<CustomPetModelRecord[]>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as CustomPetModelRecord[]) || []);
      req.onerror = () => reject(req.error ?? new Error('Không thể tải danh sách mô hình .glb.'));
    });
    return records
      .filter(r => r && typeof r.key === 'string')
      .map(toMeta)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  } finally {
    db?.close();
  }
}

export async function deleteCustomPetModel(
  species: SavingsPetSpecies,
  stageId: PetStageId
): Promise<void> {
  if (!hasIndexedDb()) return;
  const db = await openModelDb();
  try {
    const key = makePetModelKey(species, stageId);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Không thể xóa mô hình tùy chỉnh.'));
    });
  } finally {
    db.close();
  }
}

export async function clearAllCustomPetModels(): Promise<void> {
  if (!hasIndexedDb()) return;
  const db = await openModelDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Không thể xóa toàn bộ mô hình tùy chỉnh.'));
    });
  } finally {
    db.close();
  }
}

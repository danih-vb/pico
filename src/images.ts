/**
 * Imagens de comprovantes/justificativas: ficam no IndexedDB do aparelho (o localStorage é pequeno demais).
 * Reduzidas para ~1400 px em JPEG. Se o IndexedDB não existir (modo privado), usa memória até fechar o app.
 */
const DB = 'pico-images';
const STORE = 'img';
const mem = new Map<string, Blob>();

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('sem indexedDB'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function downscale(file: Blob, max = 1400): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.82));
  } catch {
    return file;
  }
}

export async function saveImage(id: string, file: Blob): Promise<void> {
  const blob = await downscale(file);
  mem.set(id, blob);
  try {
    const db = await open();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(blob, id);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    /* fica só em memória */
  }
}

export async function loadImage(id: string): Promise<Blob | null> {
  if (mem.has(id)) return mem.get(id)!;
  try {
    const db = await open();
    return await new Promise<Blob | null>((res) => {
      const rq = db.transaction(STORE).objectStore(STORE).get(id);
      rq.onsuccess = () => res((rq.result as Blob) ?? null);
      rq.onerror = () => res(null);
    });
  } catch {
    return null;
  }
}

export async function deleteImage(id: string): Promise<void> {
  mem.delete(id);
  try {
    const db = await open();
    db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id);
  } catch {
    /* ignora */
  }
}

/** Grava uma imagem já reduzida (usado ao restaurar um pacote com fotos). */
export async function putImage(id: string, blob: Blob): Promise<void> {
  mem.set(id, blob);
  try {
    const db = await open();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(blob, id);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    /* fica só em memória */
  }
}

export const blobToDataURL = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
export const dataURLToBlob = (u: string): Blob => {
  const [head, b64] = u.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg';
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
};

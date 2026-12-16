import type { OperatorShiftInput } from "@/app/dashboard/operator-log/actions";
import type { StageRunCompleteInput } from "@/lib/stoneplant";

export type OfflineMutationType =
  | "operator_shift"
  | "downtime_reason"
  | "groove_cut_row"
  | "stage_run_complete";

export interface DowntimeReasonOfflinePayload {
  operationId: number;
  category: string;
  reason?: string;
}

export interface GrooveCutRowOfflinePayload {
  operationId: number;
  machineCode: string;
  grooveSet: number | null;
  slabsInput: string;
  stonesInput: string;
  notes?: string;
}

export type OfflineMutationPayload =
  | { type: "operator_shift"; payload: OperatorShiftInput }
  | { type: "downtime_reason"; payload: DowntimeReasonOfflinePayload }
  | { type: "groove_cut_row"; payload: GrooveCutRowOfflinePayload }
  | { type: "stage_run_complete"; payload: StageRunCompleteInput };

export interface QueuedOfflineMutation {
  clientId: string;
  type: OfflineMutationType;
  summary: string;
  payload:
    | OperatorShiftInput
    | DowntimeReasonOfflinePayload
    | GrooveCutRowOfflinePayload
    | StageRunCompleteInput;
  createdAt: string;
  attempts: number;
  lastError: string | null;
}

export interface SyncQueueReport {
  synced: number;
  failed: number;
  remaining: number;
}

export const OFFLINE_QUEUE_EVENT = "wirecut:offline-queue-changed";

const DB_NAME = "wirecut-offline-db";
const DB_VERSION = 1;
const STORE_NAME = "pending_mutations";
const LS_FALLBACK_KEY = "wirecut:offline-queue:v1";

export function createClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `off-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isBrowserOffline(): boolean {
  if (typeof navigator === "undefined") return false;
  return navigator.onLine === false;
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (isBrowserOffline()) return true;
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    err.name === "TypeError" ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("load failed") ||
    msg.includes("fetch failed") ||
    msg.includes("internet")
  );
}

function notifyQueueChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT));
  }
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      dbPromise = null;
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "clientId" });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("Failed to open IndexedDB"));
    };
  });

  return dbPromise;
}

function readLocalFallback(): QueuedOfflineMutation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedOfflineMutation[]) : [];
  } catch {
    return [];
  }
}

function writeLocalFallback(items: QueuedOfflineMutation[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

export async function listOfflineMutations(): Promise<QueuedOfflineMutation[]> {
  if (typeof window === "undefined") return [];
  try {
    const db = await openDb();
    return await new Promise<QueuedOfflineMutation[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result ?? []) as QueuedOfflineMutation[];
        items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readLocalFallback().sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );
  }
}

export async function enqueueOfflineMutation(
  entry: OfflineMutationPayload & { summary: string }
): Promise<QueuedOfflineMutation> {
  const item: QueuedOfflineMutation = {
    clientId: createClientId(),
    type: entry.type,
    summary: entry.summary,
    payload: entry.payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
    lastError: null,
  };

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = readLocalFallback();
    existing.push(item);
    writeLocalFallback(existing);
  }

  notifyQueueChanged();
  return item;
}

export async function removeOfflineMutation(clientId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(clientId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = readLocalFallback().filter((i) => i.clientId !== clientId);
    writeLocalFallback(existing);
  }

  notifyQueueChanged();
}

export async function updateOfflineMutationError(
  clientId: string,
  errorMessage: string
): Promise<void> {
  const items = await listOfflineMutations();
  const target = items.find((i) => i.clientId === clientId);
  if (!target) return;

  const updated: QueuedOfflineMutation = {
    ...target,
    attempts: target.attempts + 1,
    lastError: errorMessage,
  };

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const next = items.map((i) => (i.clientId === clientId ? updated : i));
    writeLocalFallback(next);
  }

  notifyQueueChanged();
}

let activeSyncPromise: Promise<SyncQueueReport> | null = null;

export async function syncOfflineQueue(): Promise<SyncQueueReport> {
  if (isBrowserOffline()) {
    const items = await listOfflineMutations();
    return { synced: 0, failed: 0, remaining: items.length };
  }

  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    const items = await listOfflineMutations();
    if (items.length === 0) {
      return { synced: 0, failed: 0, remaining: 0 };
    }

    let synced = 0;
    let failed = 0;

    for (const item of items) {
      if (isBrowserOffline()) break;
      try {
        const resp = await fetch("/api/offline-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId: item.clientId,
            type: item.type,
            payload: item.payload,
          }),
        });

        // Middleware redirects unauthenticated requests to /login (HTML, HTTP 200)
        const sessionExpired =
          resp.status === 401 ||
          (resp.redirected && new URL(resp.url).pathname.startsWith("/login"));

        const data = sessionExpired
          ? null
          : ((await resp.json().catch(() => null)) as {
              ok?: boolean;
              error?: string;
            } | null);

        if (!sessionExpired && resp.ok && data?.ok) {
          await removeOfflineMutation(item.clientId);
          synced += 1;
        } else {
          const msg = sessionExpired
            ? "Session expired — please sign in again, records are kept on this device."
            : data?.error || `Sync failed (HTTP ${resp.status})`;
          await updateOfflineMutationError(item.clientId, msg);
          failed += 1;
          // Stop if session expired or server unreachable
          if (sessionExpired || resp.status >= 500) break;
        }
      } catch (err) {
        await updateOfflineMutationError(
          item.clientId,
          err instanceof Error ? err.message : "Network unavailable"
        );
        failed += 1;
        break;
      }
    }

    const remainingItems = await listOfflineMutations();
    return { synced, failed, remaining: remainingItems.length };
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

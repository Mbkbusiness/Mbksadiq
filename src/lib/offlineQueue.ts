export type OfflineActionType = 'CREATE_SALE' | 'CREATE_EXPENSE' | 'CREATE_TRANSFER' | 'CREATE_SAVINGS_TXN';

export interface OfflineQueueItem {
  id: string;
  clientIdempotencyKey: string;
  actionType: OfflineActionType;
  branchId: string;
  payload: Record<string, unknown>;
  createdAt: string;
  status: 'pending' | 'syncing' | 'failed';
  error?: string;
  attempts: number;
}

const STORAGE_KEY = 'mbksadiq_erp_offline_queue_v1';

export function enqueueOfflineItem(
  queue: OfflineQueueItem[],
  item: Omit<OfflineQueueItem, 'status' | 'attempts'>
): OfflineQueueItem[] {
  if (queue.some((q) => q.clientIdempotencyKey === item.clientIdempotencyKey)) {
    return queue;
  }
  return [
    ...queue,
    {
      ...item,
      status: 'pending',
      attempts: 0,
    },
  ];
}

export function removeSyncedItem(queue: OfflineQueueItem[], id: string): OfflineQueueItem[] {
  return queue.filter((q) => q.id !== id);
}

export function markItemFailed(
  queue: OfflineQueueItem[],
  id: string,
  error: string
): OfflineQueueItem[] {
  return queue.map((q) =>
    q.id === id
      ? { ...q, status: 'failed', error, attempts: q.attempts + 1 }
      : q
  );
}

export function loadOfflineQueue(): OfflineQueueItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(queue: OfflineQueueItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server-device';
  const key = 'mbksadiq_device_id';
  let id = window.localStorage.getItem(key);
  if (!id) {
    id = `DEV-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}

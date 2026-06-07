/**
 * pLimit / pAll: promise concurrency control.
 */

export interface PLimit {
  <T>(fn: () => Promise<T>): Promise<T>;
  activeCount: number;
  pendingCount: number;
  clearQueue: () => void;
}

export function pLimit(concurrency: number): PLimit {
  if (concurrency < 1) throw new Error('concurrency must be >= 1');
  const queue: Array<() => void> = [];
  let active = 0;

  const next = (): void => {
    while (active < concurrency && queue.length > 0) {
      const job = queue.shift()!;
      active++;
      job();
    }
  };

  const limit = (<T>(fn: () => Promise<T>): Promise<T> => {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        fn().then(resolve, reject).finally(() => {
          active--;
          next();
        });
      });
      next();
    });
  }) as PLimit;

  Object.defineProperty(limit, 'activeCount', { get: () => active });
  Object.defineProperty(limit, 'pendingCount', { get: () => queue.length });
  limit.clearQueue = () => {
    queue.length = 0;
  };
  return limit;
}

export async function pAll<T>(items: readonly T[], fn: (item: T) => Promise<unknown>, concurrency = 4): Promise<unknown[]> {
  const limit = pLimit(concurrency);
  return Promise.all(items.map((it) => limit(() => fn(it))));
}

export function pQueue(concurrency = 1): PLimit {
  return pLimit(concurrency);
}

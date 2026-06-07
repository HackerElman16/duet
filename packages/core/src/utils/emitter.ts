/**
 * Async event emitter: typed pub/sub for app-wide events.
 */

export type AsyncEventHandler<T> = (value: T) => void | Promise<void>;

export class Emitter<T extends Record<string, unknown>> {
  private handlers: { [K in keyof T]?: Set<AsyncEventHandler<T[K]>> } = {};

  on<K extends keyof T>(event: K, handler: AsyncEventHandler<T[K]>): () => void {
    if (!this.handlers[event]) this.handlers[event] = new Set();
    this.handlers[event]!.add(handler);
    return () => this.off(event, handler);
  }

  off<K extends keyof T>(event: K, handler: AsyncEventHandler<T[K]>): void {
    this.handlers[event]?.delete(handler);
  }

  async emit<K extends keyof T>(event: K, value: T[K]): Promise<void> {
    const set = this.handlers[event];
    if (!set) return;
    await Promise.all(Array.from(set).map((h) => Promise.resolve(h(value))));
  }

  listenerCount<K extends keyof T>(event: K): number {
    return this.handlers[event]?.size ?? 0;
  }
}

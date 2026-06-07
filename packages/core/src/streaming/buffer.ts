/**
 * Streaming buffer: accumulates text deltas and flushes complete chunks.
 * Used to make streaming output feel more like token-batched display.
 */

export interface BufferOptions {
  minChunkSize: number;
  maxChunkSize: number;
  maxDelayMs: number;
  flushOn?: RegExp;
}

export class StreamBuffer {
  private buffer = '';
  private lastFlush = Date.now();
  private opts: BufferOptions;
  private resolvers: Array<{ resolve: (text: string) => void; reject: (e: Error) => void }> = [];
  private timer: NodeJS.Timeout | null = null;
  private closed = false;

  constructor(opts?: Partial<BufferOptions>) {
    this.opts = {
      minChunkSize: opts?.minChunkSize ?? 16,
      maxChunkSize: opts?.maxChunkSize ?? 256,
      maxDelayMs: opts?.maxDelayMs ?? 50,
      ...(opts?.flushOn ? { flushOn: opts.flushOn } : {}),
    };
  }

  push(delta: string): string | null {
    if (this.closed) return null;
    this.buffer += delta;
    this.lastFlush = Date.now();
    if (this.shouldFlush()) return this.flush();
    this.scheduleFlush();
    return null;
  }

  private shouldFlush(): boolean {
    if (this.buffer.length >= this.opts.maxChunkSize) return true;
    if (this.buffer.length >= this.opts.minChunkSize && Date.now() - this.lastFlush >= this.opts.maxDelayMs) return true;
    if (this.opts.flushOn && this.opts.flushOn.test(this.buffer)) {
      // reset the part matched so we don't flush mid-content twice
      this.buffer = this.buffer.replace(this.opts.flushOn, '');
      return true;
    }
    return false;
  }

  private scheduleFlush(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.buffer.length >= this.opts.minChunkSize) this.flush();
    }, this.opts.maxDelayMs);
  }

  flush(): string {
    const out = this.buffer;
    this.buffer = '';
    if (out) {
      for (const r of this.resolvers) r.resolve(out);
      this.resolvers = [];
    }
    return out;
  }

  end(): string {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    return this.flush();
  }

  async next(): Promise<string> {
    if (this.buffer) {
      const out = this.buffer;
      this.buffer = '';
      return out;
    }
    if (this.closed) return '';
    return new Promise((resolve, reject) => {
      this.resolvers.push({ resolve, reject });
    });
  }
}

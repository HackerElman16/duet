/**
 * RateLimiter: simple token-bucket rate limiter for outbound API calls.
 */

export interface RateLimiterConfig {
  tokensPerSecond: number;
  burst: number;
}

export class RateLimiter {
  private tokens: number;
  private lastRefill: number;
  private capacity: number;
  private rate: number;

  constructor(cfg: RateLimiterConfig) {
    this.rate = cfg.tokensPerSecond;
    this.capacity = cfg.burst;
    this.tokens = cfg.burst;
    this.lastRefill = Date.now();
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = (now - this.lastRefill) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.rate);
    this.lastRefill = now;
  }

  tryAcquire(n = 1): boolean {
    this.refill();
    if (this.tokens >= n) {
      this.tokens -= n;
      return true;
    }
    return false;
  }

  async acquire(n = 1): Promise<void> {
    while (!this.tryAcquire(n)) {
      const wait = ((n - this.tokens) / this.rate) * 1000;
      await new Promise((r) => setTimeout(r, Math.min(wait, 1000)));
    }
  }

  available(): number {
    this.refill();
    return this.tokens;
  }
}

/**
 * Streaming aggregator: combines text and tool events from multiple
 * providers into a unified event stream.
 */

import { AgentEvent, StreamEvent, Usage } from '../types.js';

export interface StreamHandle {
  events: AsyncIterable<AgentEvent>;
  cancel: () => void;
}

export interface AggregatorOptions {
  onUsage?: (usage: Usage, model: string) => void;
  onText?: (text: string) => void;
  onToolCall?: (name: string, args: Record<string, unknown>) => void;
}

export class StreamAggregator {
  private buffer: AgentEvent[] = [];
  private resolvers: ((value: IteratorResult<AgentEvent>) => void)[] = [];
  private closed = false;
  private usage: Usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

  push(e: AgentEvent): void {
    if (this.closed) return;
    if (e.type === 'usage' && e.usage) {
      this.usage = {
        inputTokens: this.usage.inputTokens + e.usage.inputTokens,
        outputTokens: this.usage.outputTokens + e.usage.outputTokens,
        totalTokens: this.usage.totalTokens + e.usage.totalTokens,
      };
    }
    if (this.resolvers.length > 0) {
      const r = this.resolvers.shift()!;
      r({ value: e, done: false });
    } else {
      this.buffer.push(e);
    }
  }

  close(): void {
    this.closed = true;
    while (this.resolvers.length > 0) {
      const r = this.resolvers.shift()!;
      r({ value: undefined as unknown as AgentEvent, done: true });
    }
  }

  aggregate(): AsyncIterable<AgentEvent> {
    const self = this;
    return {
      [Symbol.asyncIterator]() {
        return {
          async next(): Promise<IteratorResult<AgentEvent>> {
            if (self.buffer.length > 0) {
              return { value: self.buffer.shift()!, done: false };
            }
            if (self.closed) {
              return { value: undefined as unknown as AgentEvent, done: true };
            }
            return new Promise((resolve) => self.resolvers.push(resolve));
          },
          async return(): Promise<IteratorResult<AgentEvent>> {
            return { value: undefined as unknown as AgentEvent, done: true };
          },
        };
      },
    };
  }

  getUsage(): Usage {
    return { ...this.usage };
  }
}

export function mergeStreams(streams: AsyncIterable<StreamEvent>[]): AsyncIterable<StreamEvent> {
  async function* gen() {
    for await (const s of streams) {
      yield* s;
    }
  }
  return gen();
}

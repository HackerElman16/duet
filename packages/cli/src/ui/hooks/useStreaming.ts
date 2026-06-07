/**
 * useStreaming: incremental text streaming with auto-scroll awareness.
 */

import { useEffect, useState, useRef, useCallback } from 'react';

export interface UseStreamingOptions {
  onDelta?: (text: string) => void;
  onComplete?: (full: string) => void;
  speed?: number; // chars per frame
}

export interface UseStreamingReturn {
  text: string;
  setText: (s: string) => void;
  append: (delta: string) => void;
  reset: () => void;
  done: boolean;
}

export function useStreaming(initial: string = '', opts: UseStreamingOptions = {}): UseStreamingReturn {
  const [text, setText] = useState(initial);
  const [done, setDone] = useState(true);
  const queueRef = useRef<string>('');
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const flush = useCallback(() => {
    if (queueRef.current.length === 0) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setDone(true);
      opts.onComplete?.(text);
      return;
    }
    const step = Math.max(1, opts.speed ?? 3);
    const chunk = queueRef.current.slice(0, step);
    queueRef.current = queueRef.current.slice(step);
    setText((t) => {
      const next = t + chunk;
      opts.onDelta?.(chunk);
      return next;
    });
  }, [opts, text]);

  const append = useCallback(
    (delta: string) => {
      if (!delta) return;
      queueRef.current += delta;
      if (!timerRef.current) {
        setDone(false);
        timerRef.current = setInterval(flush, 16);
      }
    },
    [flush],
  );

  const reset = useCallback(() => {
    queueRef.current = '';
    setText('');
    setDone(true);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  return { text, setText, append, reset, done };
}

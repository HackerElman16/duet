/**
 * useLogUpdate: helper around log-update for animation frames that don't
 * need Ink reconciliation (e.g., status spinner frames).
 */

import { useEffect, useRef } from 'react';
import logUpdate from 'log-update';

export function useLogUpdate(getFrame: () => string, fps: number = 12): void {
  const ref = useRef(getFrame);
  ref.current = getFrame;
  useEffect(() => {
    const id = setInterval(() => {
      logUpdate(ref.current());
    }, 1000 / fps);
    return () => {
      clearInterval(id);
      logUpdate.clear();
    };
  }, [fps]);
}

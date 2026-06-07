/**
 * useHistory: bounded message history with file-based persistence.
 * Falls back to in-memory if file IO fails.
 */

import { useState, useCallback, useEffect } from 'react';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STORAGE_PATH = join(tmpdir(), 'duet', 'history.json');
const MAX_HISTORY = 200;

function readFromDisk(): string[] {
  try {
    if (!existsSync(STORAGE_PATH)) return [];
    const raw = readFileSync(STORAGE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
  } catch {
    // ignore
  }
  return [];
}

function writeToDisk(value: string[]): void {
  try {
    mkdirSync(dirname(STORAGE_PATH), { recursive: true });
    writeFileSync(STORAGE_PATH, JSON.stringify(value.slice(-MAX_HISTORY)), 'utf8');
  } catch {
    // ignore quota or permission errors
  }
}

export function useHistory() {
  const [history, setHistory] = useState<string[]>([]);

  useEffect(() => {
    setHistory(readFromDisk());
  }, []);

  const push = useCallback((entry: string) => {
    if (!entry.trim()) return;
    setHistory((prev) => {
      const next = [...prev, entry].slice(-MAX_HISTORY);
      writeToDisk(next);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setHistory([]);
    writeToDisk([]);
  }, []);

  return { history, push, clear };
}

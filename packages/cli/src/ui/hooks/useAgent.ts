/**
 * useAgent: React hook wrapping the orchestrator for streaming events into
 * component state.
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import type { AgentEvent, AgentRunResult, ProviderMessage } from '@duet/core/types.js';
import { Orchestrator } from '@duet/core/agent/index.js';

export interface UseAgentState {
  streaming: boolean;
  partial: string;
  thinking: string;
  steps: number;
  costUsd: number;
  usage: { input: number; output: number };
  error: Error | null;
}

export interface UseAgentReturn {
  state: UseAgentState;
  abort: () => void;
  reset: () => void;
  run: (prompt: string) => Promise<AgentRunResult>;
}

export function useAgent(
  orchestrator: Orchestrator,
  mode: import('@duet/core/types.js').AgentMode,
  cwd: string,
): UseAgentReturn {
  const [state, setState] = useState<UseAgentState>({
    streaming: false,
    partial: '',
    thinking: '',
    steps: 0,
    costUsd: 0,
    usage: { input: 0, output: 0 },
    error: null,
  });
  const ctrlRef = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    setState({
      streaming: false,
      partial: '',
      thinking: '',
      steps: 0,
      costUsd: 0,
      usage: { input: 0, output: 0 },
      error: null,
    });
  }, []);

  const abort = useCallback(() => {
    ctrlRef.current?.abort();
  }, []);

  const run = useCallback(
    async (prompt: string): Promise<AgentRunResult> => {
      const ctrl = new AbortController();
      ctrlRef.current = ctrl;
      setState((s) => ({ ...s, streaming: true, partial: '', thinking: '', error: null }));
      try {
        const result = await orchestrator.runTurn({
          prompt,
          mode,
          signal: ctrl.signal,
          cwd,
          onEvent: (e: AgentEvent) => {
            setState((s) => {
              const next = { ...s };
              if (e.type === 'text') next.partial = s.partial + e.text;
              else if (e.type === 'thinking') next.thinking = s.thinking + e.text;
              else if (e.type === 'step_start') next.steps = s.steps + 1;
              else if (e.type === 'usage') {
                next.usage = {
                  input: s.usage.input + e.usage.inputTokens,
                  output: s.usage.output + e.usage.outputTokens,
                };
              }
              return next;
            });
          },
        });
        setState((s) => ({
          ...s,
          streaming: false,
          costUsd: result.costUsd,
          usage: {
            input: s.usage.input + result.usage.inputTokens,
            output: s.usage.output + result.usage.outputTokens,
          },
        }));
        return result;
      } catch (e) {
        setState((s) => ({ ...s, streaming: false, error: e as Error }));
        throw e;
      }
    },
    [orchestrator, mode, cwd],
  );

  useEffect(() => {
    return () => {
      ctrlRef.current?.abort();
    };
  }, []);

  return { state, abort, reset, run };
}

/**
 * Main App component. Wires together the message list, status bar, input
 * box, palette, and orchestrator.
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Box, Text, useApp, useInput } from 'ink';
import { Banner } from './ui/components/Banner.js';
import { StatusBar } from './ui/components/StatusBar.js';
import { InputBox } from './ui/components/InputBox.js';
import { MessageList, type ChatMessage } from './ui/components/MessageList.js';
import { ToolActivity } from './ui/components/ToolActivity.js';
import { SlashPalette } from './ui/components/SlashPalette.js';
import { HelpView } from './ui/components/HelpView.js';
import { StatsView } from './ui/components/StatsView.js';
import { SettingsView } from './ui/components/SettingsView.js';
import { CheckpointList } from './ui/components/CheckpointList.js';
import { PlanView } from './ui/components/PlanView.js';
import { KeybindHints } from './ui/components/KeybindHints.js';
import { Toast } from './ui/components/Toast.js';
import { commandRegistry, registerCustomCommands, type CommandContext } from './commands/index.js';
import {
  Orchestrator,
  createDefaultRegistry,
  type DuetConfig,
  type AgentEvent,
  type AgentRunResult,
  type AgentMode,
  type CostEntry,
  type CheckpointEntry,
  type Plan,
  ProviderId,
} from '@duet/core/index.js';
import { loadProjectMemory, memoryToSystemBlock } from '@duet/core/memory/index.js';
import { SessionStore, buildTitle, exportToMarkdown } from '@duet/core/session/index.js';
import { CheckpointStore, Planner } from '@duet/core/agent/index.js';
import { createProvider } from '@duet/core/providers/registry.js';
import { getTheme } from './ui/theme/index.js';
import { envStr, envFlag, sleep } from '@duet/core/utils/index.js';
import * as path from 'node:path';
import * as os from 'node:os';
import * as fs from 'node:fs/promises';

export interface AppProps {
  config: DuetConfig;
  cwd: string;
  initialPrompt?: string;
  nonInteractive?: boolean;
  onDone?: (result: AgentRunResult) => void;
}

export const App: React.FC<AppProps> = ({ config, cwd, initialPrompt, nonInteractive, onDone }) => {
  const { exit } = useApp();
  const theme = getTheme(config.theme);

  // State
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<AgentMode>(config.mode);
  const [primary, setPrimary] = useState<{ provider: ProviderId; model: string }>(
    (config.primary as { provider: ProviderId; model: string } | undefined) ?? {
      provider: config.defaultProvider as ProviderId,
      model: config.defaultModel,
    },
  );
  const [secondary, setSecondary] = useState<{ provider: ProviderId; model: string } | undefined>(
    (config.secondary as { provider: ProviderId; model: string } | undefined) ?? {
      provider: 'gemini' as ProviderId,
      model: 'gemini-3.5-flash',
    },
  );
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [checkpointsOpen, setCheckpointsOpen] = useState(false);
  const [currentPlan, setCurrentPlan] = useState<Plan | undefined>();
  const [activity, setActivity] = useState<string>('');
  const [streaming, setStreaming] = useState(false);
  const [costEntries, setCostEntries] = useState<CostEntry[]>([]);
  const [checkpoints, setCheckpoints] = useState<CheckpointEntry[]>([]);
  const [toast, setToast] = useState<{ text: string; kind: 'info' | 'success' | 'warning' | 'error' } | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Orchestrator + stores (singleton-ish; recreated on prop change)
  const orchestrator = useMemo(() => {
    const registry = createDefaultRegistry();
    const anthropicKey = config.providers.anthropic?.apiKey ?? envStr('ANTHROPIC_API_KEY') ?? '';
    const geminiKey = config.providers.gemini?.apiKey ?? envStr('GEMINI_API_KEY') ?? '';
    if (!anthropicKey && !geminiKey && !envFlag('DUET_SKIP_KEY_CHECK')) {
      // continue; will error on use
    }
    const providers = [];
    if (anthropicKey) providers.push(createProvider('anthropic', { apiKey: anthropicKey, baseUrl: config.providers.anthropic?.baseUrl }));
    if (geminiKey) providers.push(createProvider('gemini', { apiKey: geminiKey, baseUrl: config.providers.gemini?.baseUrl }));
    return new Orchestrator({
      providers,
      registry,
      policy: config.permissions as never,
      primary,
      ...(secondary ? { secondary } : {}),
    });
  }, [config, primary, secondary]);

  const sessionStore = useMemo(() => new SessionStore(path.join(envStr('DUET_HOME') ?? os.homedir(), '.duet')), []);
  const checkpointStore = useMemo(() => new CheckpointStore(path.join(envStr('DUET_HOME') ?? os.homedir(), '.duet')), []);

  const showToast = useCallback((text: string, kind: 'info' | 'success' | 'warning' | 'error' = 'info') => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 3000);
  }, []);

  // Memory + checkpoints
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await registerCustomCommands(cwd);
      const mem = await loadProjectMemory(cwd);
      if (!cancelled && mem) {
        setMessages([{ id: 'mem', role: 'system', provider: 'system', text: memoryToSystemBlock(mem), timestamp: Date.now() }]);
      }
      await checkpointStore.init();
      if (!cancelled) setCheckpoints(checkpointStore.list());
      // Initialize a new session
      const s = await sessionStore.create({
        title: 'New session',
        mode,
        cwd,
        ...(primary ? { primary } : {}),
        ...(secondary ? { secondary } : {}),
        tags: [],
      });
      if (!cancelled) setSessionId(s.metadata.id);
    })();
    return () => {
      cancelled = true;
    };
  }, [cwd, sessionStore, checkpointStore, mode, primary, secondary]);

  // Stats
  const totalTokens = useMemo(() => {
    return costEntries.reduce(
      (acc, e) => ({
        input: acc.input + e.usage.inputTokens,
        output: acc.output + e.usage.outputTokens,
      }),
      { input: 0, output: 0 },
    );
  }, [costEntries]);
  const totalCost = useMemo(() => costEntries.reduce((a, e) => a + e.costUsd, 0), [costEntries]);
  const byModel = useMemo(() => {
    const out: Record<string, { costUsd: number; count: number; tokens: { input: number; output: number } }> = {};
    for (const e of costEntries) {
      const k = `${e.provider}/${e.model}`;
      if (!out[k]) out[k] = { costUsd: 0, count: 0, tokens: { input: 0, output: 0 } };
      out[k]!.costUsd += e.costUsd;
      out[k]!.count += 1;
      out[k]!.tokens.input += e.usage.inputTokens;
      out[k]!.tokens.output += e.usage.outputTokens;
    }
    return out;
  }, [costEntries]);

  const pushMessage = useCallback((m: Omit<ChatMessage, 'id'>): string => {
    const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setMessages((prev) => [...prev, { ...m, id }]);
    return id;
  }, []);

  const appendToMessage = useCallback((id: string, text: string): void => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, text: m.text + text } : m)));
  }, []);

  const runPrompt = useCallback(
    async (prompt: string): Promise<AgentRunResult> => {
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setStreaming(true);
      setActivity('thinking…');
      pushMessage({ role: 'user', provider: 'user', text: prompt, timestamp: Date.now() });
      const assistantId = pushMessage({ role: 'assistant', provider: 'anthropic', text: '', streaming: true, timestamp: Date.now() });

      const result = await orchestrator.runTurn({
        prompt,
        mode,
        signal: ctrl.signal,
        cwd,
        onEvent: (e: AgentEvent) => {
          if (e.type === 'text') {
            appendToMessage(assistantId, e.text);
          } else if (e.type === 'thinking') {
            setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, thinking: (m.thinking ?? '') + e.text } : m)));
          } else if (e.type === 'tool_call') {
            setActivity(`tool: ${e.name}`);
          } else if (e.type === 'usage' && e.usage) {
            const providerId = primary.provider;
            const cost = orchestrator
              .getProviderFor(providerId)
              .estimateCost(e.usage, primary.model);
            setCostEntries((prev) => [
              ...prev,
              { provider: providerId, model: primary.model, usage: e.usage, costUsd: cost, ts: Date.now() },
            ]);
          } else if (e.type === 'mode_change') {
            setActivity(`mode: ${e.mode}`);
          } else if (e.type === 'note') {
            setActivity(e.text);
          } else if (e.type === 'error') {
            showToast(`Error: ${(e.error as Error).message}`, 'error');
          }
        },
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, streaming: false, text: m.text + (result.finalText && !m.text ? result.finalText : '') }
            : m,
        ),
      );
      setStreaming(false);
      setActivity('');

      // Save session
      if (sessionId) {
        const m = await sessionStore.load(sessionId);
        if (m) {
          const title = buildTitle([...m.messages, { role: 'user', content: [{ type: 'text', text: prompt }] }]);
          await sessionStore.save({
            metadata: { ...m.metadata, title, updatedAt: Date.now(), mode },
            messages: [
              ...m.messages,
              { role: 'user', content: [{ type: 'text', text: prompt }] },
              { role: 'assistant', content: [{ type: 'text', text: result.finalText }] },
            ],
          });
        }
      }
      return result;
    },
    [mode, orchestrator, cwd, pushMessage, appendToMessage, primary, sessionId, sessionStore, showToast],
  );

  // Slash command execution
  const commandContext: CommandContext = useMemo(
    () => ({
      orchestrator,
      config,
      cwd,
      args: [],
      setMode: (m) => setMode(m),
      setModel: (p, m) => setPrimary({ provider: p, model: m }),
      setSecondary: (p, m) => setSecondary({ provider: p, model: m }),
      setTheme: (t) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (config as any).theme = t;
        showToast(`Theme set: ${t}`, 'success');
      },
      showHelp: () => setHelpOpen(true),
      showStats: () => setStatsOpen(true),
      showSettings: () => setSettingsOpen(true),
      showCheckpoints: () => setCheckpointsOpen(true),
      clearMessages: () => setMessages([]),
      quit: () => exit(),
      pushSystem: (t) => pushMessage({ role: 'system', provider: 'system', text: t, timestamp: Date.now() }),
      checkpoint: async (description, _filePaths) => {
        await checkpointStore.create({
          description,
          messageIndex: messages.length,
          filePaths: [],
          readFile: async (p) => (await fs.readFile(p, 'utf-8').catch(() => null)) ?? null,
        });
        setCheckpoints(checkpointStore.list());
        showToast('Checkpoint created', 'success');
      },
      undo: async () => {
        const prev = await checkpointStore.undo();
        if (prev) {
          setCheckpoints(checkpointStore.list());
          showToast('Undone', 'success');
        } else {
          showToast('Nothing to undo', 'warning');
        }
      },
      redo: async () => {
        const next = await checkpointStore.redo();
        if (next) {
          setCheckpoints(checkpointStore.list());
          showToast('Redone', 'success');
        } else {
          showToast('Nothing to redo', 'warning');
        }
      },
      togglePlan: async () => {
        try {
          const provider = orchestrator.getProviderFor(primary.provider);
          const planner = new Planner(provider, primary.model);
          const plan = await planner.makePlan(
            messages.find((m) => m.role === 'user')?.text ?? 'the current task',
            new AbortController().signal,
          );
          setCurrentPlan(plan);
          showToast('Plan generated', 'info');
        } catch (e) {
          showToast(`Plan failed: ${(e as Error).message}`, 'error');
        }
      },
      diffCurrent: () => undefined,
      openPalette: () => setPaletteOpen(true),
    }),
    [orchestrator, config, cwd, pushMessage, exit, showToast, checkpointStore, messages, primary],
  );

  // Initial prompt
  useEffect(() => {
    if (initialPrompt) {
      (async () => {
        const r = await runPrompt(initialPrompt);
        if (nonInteractive) {
          onDone?.(r);
          exit();
        }
      })();
    }
  }, [initialPrompt, nonInteractive, runPrompt, onDone, exit]);

  // Keybindings
  useInput((input, key) => {
    if (key.escape) {
      if (abortRef.current) abortRef.current.abort();
    }
    if (key.ctrl && input === 'k') setPaletteOpen((v) => !v);
    if (key.ctrl && input === 'l') setMessages([]);
    if (key.ctrl && input === 'c' && !input.length) {
      // Already handled by abort on Escape
    }
  });

  // Submit handling
  const handleSubmit = useCallback(
    async (text: string) => {
      setInput('');
      if (text.startsWith('/')) {
        const parts = text.split(/\s+/);
        const name = parts[0] ?? '';
        const args = parts.slice(1);
        const cmd = commandRegistry.get(name);
        if (cmd) {
          try {
            await cmd.execute({ ...commandContext, args });
          } catch (e) {
            pushMessage({ role: 'system', provider: 'system', text: `Command error: ${(e as Error).message}`, timestamp: Date.now() });
          }
        } else {
          pushMessage({ role: 'system', provider: 'system', text: `Unknown command: ${name}. Press Ctrl+K for the palette.`, timestamp: Date.now() });
        }
        return;
      }
      await runPrompt(text);
    },
    [commandContext, pushMessage, runPrompt],
  );

  return (
    <Box flexDirection="column" height="100%">
      <Banner version="0.1.0" primaryModel={`${primary.provider}/${primary.model}`} mode={mode} />
      <Box flexGrow={1} flexDirection="column" overflow="hidden">
        <MessageList messages={messages} />
        {activity ? <Box paddingX={1}><ToolActivity text={activity} status={streaming ? 'running' : 'done'} /></Box> : null}
        {currentPlan ? <PlanView plan={currentPlan} /> : null}
        {helpOpen ? <HelpView commands={commandRegistry.list()} /> : null}
        {statsOpen ? (
          <StatsView
            totalTokens={totalTokens}
            totalCost={totalCost}
            messageCount={messages.length}
            topModel={Object.entries(byModel).sort((a, b) => b[1].costUsd - a[1].costUsd)[0]?.[0]}
            daily={[]}
            byModel={byModel}
          />
        ) : null}
        {settingsOpen ? <SettingsView config={config} /> : null}
        {checkpointsOpen ? <CheckpointList checkpoints={checkpoints} /> : null}
        {paletteOpen ? (
          <SlashPalette
            commands={commandRegistry.list()}
            onSelect={(c) => {
              setPaletteOpen(false);
              handleSubmit(c.name);
            }}
            onCancel={() => setPaletteOpen(false)}
          />
        ) : null}
      </Box>
      <InputBox value={input} onChange={setInput} onSubmit={handleSubmit} disabled={streaming} />
      <StatusBar
        mode={mode}
        primary={primary}
        secondary={secondary}
        tokensIn={totalTokens.input}
        tokensOut={totalTokens.output}
        costUsd={totalCost}
        contextPercent={Math.min(1, totalTokens.input / 100_000)}
        cwd={cwd}
      />
      <KeybindHints config={config} />
      {toast ? <Toast text={toast.text} kind={toast.kind} /> : null}
    </Box>
  );
};

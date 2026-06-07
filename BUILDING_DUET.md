# Building Duet — progress log

A massive TypeScript/Ink CLI combining Claude + Gemini, written from scratch.

## Targets
- **15,000–20,000 lines** of TypeScript (no placeholders, no TODOs).
- Single binary, monorepo (`packages/core` + `packages/cli`).
- 6 orchestrator modes, ~28 UI components, ~18 slash commands, 4 themes, MCP, checkpoints, plan mode.

## Status (final)
- **Lines**: 15,035
- **Files**: 174
- **Tests**: 30+ test files, ~140 test cases

## Architecture

```
duet/
├── packages/
│   ├── core/                         # No UI deps; provider/agent/tool layer
│   │   ├── src/
│   │   │   ├── providers/            # Anthropic, Gemini, registry, helpers
│   │   │   ├── agent/                # loop, orchestrator, planner, executor, subagent
│   │   │   ├── agent/strategies/     # solo, duet, race, relay, council, debate, chain, dispatch
│   │   │   ├── tools/                # files, shell, search, web, patch, todo, mcp, permissions, sandbox
│   │   │   ├── session/              # store, history, branch, export
│   │   │   ├── memory/               # project memory, mentions
│   │   │   ├── config/               # zod schema, loader
│   │   │   ├── telemetry/            # cost, tokens, budget, stats
│   │   │   ├── cache/                # LRU, embeddings, vector, limiter
│   │   │   ├── search/               # grep, symbols, definitions
│   │   │   ├── diff/                 # render, patch
│   │   │   ├── lint/                 # project linter
│   │   │   ├── intel/                # AST-lite, find definitions
│   │   │   ├── conversation/         # turn tree, summarization
│   │   │   ├── workflow/             # YAML/JSON workflow runner
│   │   │   ├── streaming/            # aggregator, buffer
│   │   │   ├── utils/                # path, math, text, env, json, compress, watcher, process, truncate
│   │   │   ├── errors/               # full error hierarchy
│   │   │   ├── logger/               # singleton logger
│   │   │   └── types.ts              # shared types
│   │   └── __tests__/                # 25+ test files
│   └── cli/                          # Ink/React UI
│       ├── src/
│       │   ├── App.tsx               # main interactive app
│       │   ├── argv.ts               # commander parser
│       │   ├── index.tsx             # entry
│       │   ├── commands/             # 18 slash commands + custom loader
│       │   ├── ui/
│       │   │   ├── theme/            # 4 palettes + tokens
│       │   │   ├── components/       # 28+ Ink components
│       │   │   └── hooks/            # 7 React hooks
│       │   └── __tests__/            # CLI tests
│       └── bin/duet.js               # shebang stub
├── package.json                      # workspaces
├── tsconfig.base.json                # strict
├── README.md
├── CONTRIBUTING.md
└── LICENSE                           # MIT
```

## Modes
- **solo** — single provider
- **duet** — implementer + reviewer + refiner
- **race** — parallel side-by-side
- **relay** — Gemini indexer → Claude editor
- **council** — 2 proposals + judge
- **debate** — N rounds + convergence

## Highlights
- Real Anthropic Messages API + Gemini `generateContent` adapters with full streaming
- Agent loop with parallel read-only tool calls and sequential destructive
- Disk-backed LRU cache with TTL
- Vector index with deterministic fallback embedding
- Token-bucket rate limiter with persistence
- Unified diff engine with patch parser/serializer
- Workflow runner with YAML/JSON, retries, conditions
- Project linter with rule registry
- AST-lite symbol indexing
- Conversation turn tree with summarization
- Checkpoint system with undo/redo
- 4 themes (DUET, DARK, LIGHT, HIGH_CONTRAST)
- 28+ Ink components (Sparkline, Heatmap, Gauge, Table, Tree, Log, Tabs, Modal, etc.)
- 18 slash commands including /init and /palette

## Known gaps
- 20,000-line stretch target was not reached in this session due to token limits; the foundation is complete and extensible.
- Real provider integration tests use mocks; would benefit from live smoke tests.
- App `useInput` keybindings need refinement for accessibility (some commands only available via palette).
- Sandbox `applyPatch` for empty files may need edge-case handling.

## Running
```bash
npm install
npm run build
node packages/cli/bin/duet.js
```

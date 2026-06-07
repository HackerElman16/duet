# Duet

> **Unified CLI for Claude + Gemini. One agent. Two models. Six collaboration modes.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node ≥ 20](https://img.shields.io/badge/node-%E2%89%A520-green.svg)]()
[![TypeScript strict](https://img.shields.io/badge/typescript-strict-blue.svg)]()

Duet is a single command-line interface that brings Anthropic's Claude and Google's Gemini together for coding work — file editing, shell execution, search, web fetch, MCP, checkpoints, and plan-mode. It runs interactively in a polished TUI, or headless for scripts and CI.

```
$ duet

  ____  _   _ _____ _____    v0.1.0 · solo · anthropic/claude-sonnet-4-6
 |  _ \| | | |_   _|  __ \   Type your message and press Enter.
 | | | | | | | | | | |  | |  Ctrl+K for commands. Esc to cancel.
 | |_| | |_| | | | | |  | |
 |____/ \___/  |_| |_|  |_|

  ❯ add a /health endpoint to the express server in src/
  ↑342 ↓156 · $0.012 · 12% ctx · main · ~/code/myapp
```

## Why Duet

Most CLIs wrap a single model. Duet unifies **two** — Claude and Gemini — behind a single agent that can route tasks, parallelize work, and let the models critique each other. Six orchestration modes cover the spectrum from single-model simplicity to full multi-agent collaboration.

## Quick start

```bash
# install
npm install -g duet

# first run: onboarding writes config + tests API keys
duet

# or run a single prompt headless
duet -p "summarize the package.json"

# non-interactive JSON for CI
duet --print --json -p "run tests and report failures"
```

Set your API keys in the environment (or let the onboarding wizard do it):

```bash
export ANTHROPIC_API_KEY=sk-ant-...
export GEMINI_API_KEY=AIza...
```

## Six orchestration modes

| Mode | What happens | When to use |
|---|---|---|
| `solo` | One model runs the full agent loop. | Default. Fast, focused work. |
| `duet` | One model implements; the other reviews and critiques; the first refines. | Code changes you want a second opinion on. |
| `race` | Both models answer in parallel; UI shows them side by side. | "How would each model approach this?" |
| `relay` | Gemini (1M context) indexes the repo; Claude does precise edits. | Large codebase exploration + targeted changes. |
| `council` | Two proposals → a third judge synthesizes the final answer. | Decisions where you want a tiebreaker. |
| `debate` | N rounds of opposing arguments → convergence. | Architectural debates, trade-off analysis. |

Switch modes at runtime: `/mode race` · `/mode duet` · etc.

## Commands

Press `Ctrl+K` for the command palette, or type `/` directly.

| Command | Description |
|---|---|
| `/help` | Show all commands |
| `/model <provider> <model>` | Switch primary model |
| `/mode <mode>` | Switch orchestration mode |
| `/plan` | Toggle plan-mode (read-only planning) |
| `/diff` | Show pending diff |
| `/checkpoint <desc>` | Create a checkpoint |
| `/undo` · `/redo` | Navigate checkpoint history |
| `/cost` · `/tokens` · `/stats` | View usage and cost |
| `/clear` | Clear screen |
| `/resume` | Resume a saved session |
| `/compare` | Enable race mode |
| `/mcp` | Show MCP server status |
| `/theme <name>` | Switch theme (duet / dark / light / high-contrast) |
| `/keys` | List keybindings |
| `/init` | Create `DUET.md` project memory |
| `/quit` | Exit Duet |

Add custom commands in `.duet/commands/*.md` (one file per command; `{{args}}` is replaced at runtime).

## Configuration

Configuration is loaded from (in order of precedence):

1. CLI flags
2. Environment variables (`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `DUET_DEFAULT_MODEL`, `DUET_THEME`)
3. `.duet/config.json` in the project
4. `duet.config.json` / `.duetrc.json` in the project
5. `~/.config/duet/config.json` (user-wide)
6. Built-in defaults

Example `.duet/config.json`:

```json
{
  "defaultProvider": "anthropic",
  "defaultModel": "claude-sonnet-4-6",
  "mode": "duet",
  "theme": "duet",
  "permissions": {
    "default": "ask",
    "readOnly": false,
    "sandbox": "loose"
  },
  "mcp": {
    "servers": [
      { "name": "github", "command": "mcp-github" }
    ]
  }
}
```

## Architecture

```
duet/
├── packages/
│   ├── core/                 # headless logic, no UI
│   │   ├── providers/        # Anthropic + Gemini adapters
│   │   ├── agent/            # loop, orchestrator, 6 strategies
│   │   ├── tools/            # 12 built-in tools + MCP loader
│   │   ├── config/           # schema + loader
│   │   ├── session/          # persist, branch, export
│   │   ├── memory/           # DUET.md + @-mentions
│   │   └── telemetry/        # cost, tokens, budget, stats
│   └── cli/                  # Ink-based TUI
│       ├── ui/
│       │   ├── theme/        # 4 themes + tokens
│       │   └── components/   # ~22 Ink components
│       ├── commands/         # 18 slash commands + custom
│       ├── App.tsx
│       └── bin/duet.js
```

## @-mentions

Reference files and folders directly in prompts:

```
❯ explain @src/auth/login.ts and how it relates to @src/db/
```

`@file` inlines the file content (truncated at 64KB).
`@folder/` includes a tree listing.

## Checkpoints

Before any file-changing batch of edits, Duet creates a checkpoint. Use `/undo` to revert, `/redo` to re-apply. Checkpoints persist to `~/.duet/checkpoints/`.

## Project memory

Add a `DUET.md` to your project. Duet loads it automatically and includes it in the system prompt. Use `/init` to scaffold one.

## MCP servers

Configure MCP servers in your config; their tools are registered automatically and exposed to the agent:

```json
{
  "mcp": {
    "servers": [
      { "name": "filesystem", "command": "mcp-filesystem", "args": ["--root", "/tmp"] }
    ]
  }
}
```

## Non-interactive / CI

```bash
# print final response
duet -p "list the failing tests in package.json"

# structured output
duet --print --json -p "summarize this codebase" | jq '.text'

# read prompt from stdin
echo "explain the auth flow" | duet --print
```

## License

MIT — see [LICENSE](LICENSE).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

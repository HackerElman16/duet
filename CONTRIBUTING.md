# Contributing to Duet

## Development setup

```bash
git clone https://github.com/your-org/duet
cd duet
npm install
npm run build
npm test
```

## Project layout

- `packages/core/` — headless logic (providers, agent, tools, config)
- `packages/cli/` — Ink-based TUI (components, commands, App)

The core package must remain UI-agnostic; the CLI package depends on core but not vice versa.

## Conventions

- **TypeScript strict mode.** No `any` unless at a justified boundary.
- **ESM only.** `import`/`export` syntax everywhere.
- **Tests with vitest.** Critical path must be covered; aim for ≥ 70% line coverage in `core/`.
- **Zod at the edges.** Validate tool arguments and external data with zod schemas.
- **No TODOs / placeholders** in committed code. Open an issue instead.
- **No hardcoded colors in components.** Pull from the theme tokens.

## Adding a new tool

1. Create a new file in `packages/core/src/tools/` (e.g. `myTool.ts`).
2. Export a `RegisteredTool` with `name`, `description`, `schema` (zod), `execute`, `formatResult`, `spec`.
3. Add it to `BUILTIN_TOOLS` in `packages/core/src/tools/index.ts`.
4. Add tests in `packages/core/src/__tests__/`.

## Adding a new orchestration mode

1. Create `packages/core/src/agent/strategies/myMode.ts` implementing the `Strategy` interface.
2. Add to the `STRATEGIES` map in `packages/core/src/agent/strategies/index.ts`.
3. Update the `AgentMode` type in `packages/core/src/types.ts`.
4. Update the config schema in `packages/core/src/config/schema.ts`.
5. Add tests in `packages/core/src/__tests__/strategies.test.ts`.

## Pull request flow

1. Create a feature branch.
2. Run `npm test`, `npm run lint`, `npm run typecheck` locally.
3. Open a PR with a clear description and link to any issue.
4. Wait for CI and review.

## Code of conduct

Be respectful. Assume good faith. We follow the [Contributor Covenant](https://www.contributor-covenant.org/).

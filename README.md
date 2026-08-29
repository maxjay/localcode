<p align="center">
  <picture>
    <source srcset=".github/assets/logo-ornate-dark.svg" media="(prefers-color-scheme: dark)">
    <source srcset=".github/assets/logo-ornate-light.svg" media="(prefers-color-scheme: light)">
    <img src=".github/assets/logo-ornate-light.svg" alt="localcode logo">
  </picture>
</p>
<p align="center">A fully local AI coding agent, forked from OpenCode.</p>

![OpenCode Terminal UI](packages/web/src/assets/lander/screenshot.png)

---

`localcode` is a fork of [OpenCode](https://opencode.ai) reduced to run entirely on
your own machine: it talks to a local AI provider proxy (`localhost:4200` by default)
instead of any hosted account, and it has no external deployment, sharing, telemetry,
or auto-update code path left in it. See [`LOCALCODE.md`](./LOCALCODE.md) for what
that means concretely and what's been removed.

Nothing here is published anywhere — there's no npm package, Homebrew formula, or
release page. Everything is built from source.

### Building and running

```bash
bun install

# TUI / CLI
bun run dev

# Desktop app (Electron)
bun run dev:desktop

# Web UI
bun run dev:web
```

`bun run dev` runs the CLI/TUI directly from source. To package a standalone build
(e.g. a desktop app you can launch outside this repo), see each package's own build
script (`packages/cli/script/build.ts`, `packages/desktop`'s `build`/`package` scripts).

### Agents

localcode includes two built-in agents you can switch between with the `Tab` key.

- **build** - Default, full-access agent for development work
- **plan** - Read-only agent for analysis and code exploration
  - Denies file edits by default
  - Asks permission before running bash commands
  - Ideal for exploring unfamiliar codebases or planning changes

Also included is a **general** subagent for complex searches and multistep tasks.
This is used internally and can be invoked using `@general` in messages.

### Documentation

Docs live alongside the Web UI at `packages/web/src/content/docs`. Run
`bun run dev:web` and visit `/docs` locally to browse them.

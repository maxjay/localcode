# localcode

This repo is a fork of `opencode`, reduced to run as a fully local tool.

## Why "localcode"

The premise: the only AI provider is a local proxy at `localhost:4200`.
There is no external deployment, no external sharing, no cloud auth, no
hosted search, no session sharing, no telemetry service to phone home to.
Every session and every piece of state stays on the machine running it.

Kept client surfaces: TUI, CLI, Desktop (Electron), Web UI, VS Code
extension. All of them talk to the same local server — none of them are
being removed. What's being removed is the infrastructure that only exists
to run `opencode.ai` as a hosted SaaS product alongside the open-source tool.

## Reduction plan

Domains are removed one at a time: delete the package(s), remove any
root-level references (workspaces glob, scripts, turbo.json, CI workflows),
then commit. Cross-package import check (done up front): none of the kept
packages (`core`, `cli`, `server`, `protocol`, `schema`, `client`, `sdk`,
`ai`, `util`, `ui`, `theme`, `tui`, `app`, `desktop`, `web`, `session-ui`,
`plugin`, `codemode`, `merman`, `latex`, `sdks/vscode`, dev tooling) import
from any package below — removal is structurally safe at the package-graph
level.

| # | Domain | What it was | Status |
|---|--------|-------------|--------|
| 1 | `packages/identity` | Brand/logo assets, already unreferenced by any package import | ☑ |
| 2 | `packages/posts` | Blog, deployed to Cloudflare Pages | ☑ |
| 3 | `packages/updates` | Cloudflare Worker serving update-check pings | ☑ |
| 4 | `packages/www` | opencode.ai marketing site + docs site generator | ☑ |
| 5 | `packages/enterprise` | Enterprise/Teams marketing SSR app | ☑ |
| 6 | `packages/stats` (server/app/core), root `STATS.md` + `script/stats.ts` | Hosted model-usage telemetry + leaderboard, plus the PostHog download-stats cron script | ☑ |
| 7 | `packages/function` | SST Lambda (GitHub App API glue) | ☑ |
| 8 | `packages/containers` | Dockerfiles for CI release builds | ☑ |
| 9 | `packages/console` (app/core/function/mail/resource/support) | Hosted account/billing/support SaaS console (~50M) | ☑ |
| 10 | `infra/`, root `sst.config.ts`, root `sst-env.d.ts` | SST/AWS/Cloudflare infra-as-code tying the above together | ☑ |
| 11 | `github/`, `.github/workflows/opencode.yml` | The `opencode` GitHub Action wrapper (cloud CI integration + PR-comment bot triggering it) | ☑ |
| 12 | Root config cleanup | `package.json` workspaces/scripts/deps, `turbo.json` task entries, dangling `.github/workflows/*` | ☑ (done incrementally alongside each domain above) |

Root-level docs describing a deleted service (e.g. `STATS.md`) are removed
alongside that domain.

## Validation

After each domain: `package.json`/`turbo.json` re-parsed as JSON, and a
repo-wide grep for the removed package's name/import specifier/workspace
path to confirm no dangling reference survived (this caught the two real
regressions found so far — a broken `script/generate.ts` step and the
README banner logos pointing into the deleted `packages/console` — both
fixed in the commits for their domains).

`bun install` was run once after all domains above were removed. It
resolved the workspace graph (427 packages) using the edited
`package.json`/`turbo.json` without error, then failed on an unrelated,
pre-existing dependency: `ghostty-web` (a private GitHub-tarball dependency
of `packages/app`, untouched by this work) returned `403` from the GitHub
API — a sandbox network/credentials limitation, not something introduced
by this reduction. A full `bun install` + `bun run typecheck` should be
re-run in an environment with GitHub access to that tarball to fully close
this out.

### Phase 2 validation

Same limitation held for the in-core surgery (hosted auth, auto-updater,
session-share stubs, Sentry telemetry) — no `node_modules`, so no real
typecheck. Verified instead by: (1) repo-wide grep after each domain for
every removed symbol/import path, confirming zero dangling references;
(2) `bun build --target=browser --external '*'` (treats all imports as
external, so it only checks syntax/JSX, not types) against every file this
phase edited — all passed; (3) manually tracing each `Effect` requirement-
type union (`framework/runtime.ts`) to keep it consistent with what
`index.ts`/`server-process.ts` actually `Effect.provide` after removing
`Updater.layer`. Still worth a real `bun install && bun run typecheck` in
an environment with GitHub access, same as Phase 1.

## Phase 2: no shipping, no in-core cloud features

Everything is now built locally, not published anywhere, and there is no
hosted auth, sharing, or telemetry left inside the packages we kept.

### No shipping

| Domain | What it was | Status |
|---|---|---|
| `.github/workflows/publish.yml`, `publish-vscode.yml`, `.github/publish-python-sdk.yml` (dead/commented), `nix-eval.yml`, `nix-hashes.yml` | CI pipelines that code-signed (Apple/Azure) and published to npm, VS Code Marketplace/OpenVSX, GitHub Releases, GHCR, AUR, and nixpkgs | ☑ |
| `script/publish.ts`, `script/release/`, `script/version.ts`, `script/reserve-package-names.ts`, `script/changelog.ts`, `script/raw-changelog.ts`, `script/sign-windows.ps1`, `script/update-artifact.ts` | Root release orchestration, version bumping, changelog generation, Windows code-signing, and the update-ping client for the (already-deleted) `packages/updates` worker | ☑ |
| Every package's own `script/publish.ts` (`ai`, `cli` incl. `postinstall.mjs`, `client`, `codemode`, `core`, `plugin`, `protocol`, `schema`, `sdk`, `server`, `simulation`, `theme`, `ui`) | Per-package `npm publish` scripts, only ever invoked by the root orchestrator above | ☑ |
| `sdks/vscode/script/publish`, `sdks/vscode/script/release` | VS Code extension's own marketplace publish/release scripts (the extension itself is kept) | ☑ |
| Root `install` script | The `curl \| bash` installer for externally-hosted CLI releases | ☑ |
| `nix/opencode.nix`, `nix/desktop.nix`, `nix/electron.nix`, `nix/node_modules.nix`, `nix/hashes.json`, `nix/scripts/` | Reproducible nixpkgs-distribution package derivations | ☑ |
| `flake.nix` | Trimmed to just its local `devShell` — the `overlays`/`packages` outputs (nixpkgs distribution) removed | ☑ |
| `packages/desktop/electron-builder.config.ts`, `packages/desktop/scripts/utils.ts` | Windows code-signing hooks that shelled out to the now-deleted `sign-windows.ps1` | ☑ |
| `.opencode/command/changelog.md` | AI slash-command that generated release changelog entries via the deleted `script/raw-changelog.ts` | ☑ |
| `.github/workflows/test.yml` | Dropped the "Verify published codemode package" dry-run step for the deleted `packages/codemode/script/publish.ts` | ☑ |

Left alone deliberately: `packages/sdk/script/verify-package.ts` (a pack-integrity
sanity check, not a publish action) and `packages/codemode`'s own build/test
scripts. `.opencode/command/translate.md` and `issues.md` are community/public-repo
automation adjacent to shipping but weren't touched this pass — flagged below.

### In-core cloud/auth/share code

Survey findings (grepped `core`, `cli`, `server`, `protocol`, `schema`, `client`,
`sdk`, `tui`, `app`, `desktop` for hosted auth, sharing, auto-update, and
telemetry call sites):

- **Hosted auth is real and live**: `packages/core/src/plugin/provider/opencode.ts`
  is a built-in provider plugin that runs a device-code OAuth flow against
  `https://opencode.ai/console` (the exact backend `packages/console`
  implemented, already deleted) and fetches provider config from
  `<server>/api/config`. Registered in `packages/core/src/plugin/provider.ts`.
  To remove — it's the "opencode zen" cloud model gateway, unrelated to the
  local provider proxy.
- **Auto-updater is real and live, and the bigger find**: `packages/cli/src/services/updater.ts`
  (+ `updater-action.ts`, `updater.test.ts`) calls `https://update.opencode.ai/api/...`
  (the exact Cloudflare Worker `packages/updates` implemented, already deleted)
  by default on CLI startup, and can shell out to `curl https://opencode.ai/v2/install`
  to self-upgrade. Wired in from `server-process.ts`, `index.ts`,
  `framework/runtime.ts`, `commands/handlers/default.ts`. This is the one
  component that reaches the internet unconditionally unless
  `OPENCODE_LOCAL`/`OPENCODE_DISABLE_AUTOUPDATE` is set — top priority to remove.
- **Session sharing is not actually implemented in this v2 codebase** — no
  network sync code exists anywhere (`opncd.ai`, `/api/share`, etc. all came
  up empty). What exists is only: two TUI command stubs
  (`session.share`/`session.unshare` in `packages/tui/src/routes/session/index.tsx`)
  whose handlers are literally `() => unavailable("Sharing")`; a dormant
  `share`/`autoshare` config schema field in `packages/core`/`packages/schema`
  that nothing reads to gate behavior; legacy v1 session-migration types; and
  a docs page (`packages/web/src/content/docs/share.mdx` + 21 translations)
  describing a hosted feature that doesn't exist here. Low-risk cleanup:
  remove the dead stub commands and the misleading docs; leave the harmless
  dormant config field (generic config plumbing, not worth the schema churn).
- **Telemetry is real, now removed**: Sentry crash reporting was wired into
  `packages/app` (`entry.tsx` init, `app.tsx`'s error-boundary
  `captureException`, `shell/errors/error.tsx`'s manual "Report" button,
  `vite.config.ts`'s source-map-upload plugin) and `packages/desktop`
  (`renderer/startup/sentry.ts`, `renderer/index.tsx`,
  `electron.vite.config.ts`'s equivalent plugin). All of it — including the
  `@sentry/solid`/`@sentry/vite-plugin` catalog entries and both packages'
  dependencies, the `VITE_SENTRY_*` env typings, and the manual-report UI —
  removed; `packages/desktop/src/renderer/startup/sentry.ts`'s surviving
  `desktopVersion()` export moved to a new `startup/version.ts`. No PostHog
  found outside the already-deleted `script/stats.ts`.
- The `opencode stats` CLI command (`packages/cli/src/commands/handlers/stats.ts`)
  only queries the user's own local server — not a cloud service. Left alone.

**Removed:**

- `packages/core/src/plugin/provider/opencode.ts` (+ its test) — the built-in
  "opencode zen" provider plugin and its device-code OAuth flow against
  `opencode.ai/console`. Deregistered from `packages/core/src/plugin/provider.ts`.
- `packages/cli/src/services/updater.ts`, `updater-action.ts`, `updater.test.ts`
  — the CLI's auto-update checker. Removed the `Updater.Service`/`Updater.layer`
  wiring from `server-process.ts` (including its 10-minute repeating check
  loop on every local server), `index.ts`, `framework/runtime.ts`'s
  requirement types, and the one-shot check in `commands/handlers/default.ts`.

**Left in place (not wired to any live behavior, low-value/high-risk to touch this pass):**

- `share`/`autoshare` and `autoupdate` config schema fields (`packages/schema`,
  `packages/core/src/v1/config`) — dormant, nothing reads them to gate
  behavior now. Removing them means schema+protocol+openapi+client codegen
  churn for zero functional change, and this environment can't run the
  generator to verify it (see Validation).
- ~~The two `unavailable("Sharing")`/`unavailable("Unsharing")` TUI command
  stubs~~ — removed, along with their default keybinds (`session.share`/
  `session.unshare` in `packages/tui/src/config/keybind.ts` and their v1
  alias/default-keybind pairs in `config/v1/keybind.ts`), the now-dead
  `unavailable()` helper, the `"session.share"` literal in the
  `TuiEvent.CommandExecute` schema union (`packages/schema/src/tui-event.ts`
  — a `Schema.Union([Literals, String])`, so this was a docs-only literal,
  not a validation gate), and the `share.mdx` docs page in all 18 languages.
  Left alone: other docs pages (`config.mdx`, `tui.mdx`, `index.mdx`, etc.,
  across 18 locales) still link to `/docs/share`, now a 404 — no link
  checker runs in CI, and fixing translated prose across 18 locale trees
  for one dead cross-link is out of proportion to this cleanup; and the
  historical DB migration `20260127222353_familiar_lady_ursula.ts` that
  created a `session_share` table — migrations are immutable once applied,
  never edit or delete a past one. `packages/client/src/promise/generated/types.ts`
  still lists `"session.share"` — it's generated output; needs
  `bun run generate` from `packages/client` to resync, not a hand edit.
- `packages/desktop/src/main/updater/*` — the Electron app's own update
  checker. It's gated by `UPDATER_ENABLED = app.isPackaged && CHANNEL !== "dev"`,
  and nothing in our local build flow sets `OPENCODE_CHANNEL` to `beta`/`prod`
  anymore (that only ever happened in the release CI we deleted), so it's
  already inert by construction. Not excised — Electron IPC plumbing across
  main/renderer/shared, higher risk to touch without a way to verify the
  build here.

## Candidates identified but out of scope for this pass

Found while surveying, not yet acted on — flagging for a future pass rather
than deleting unilaterally, since they're closer to "how we publish the kept
client surfaces" than pure cloud-SaaS infra:

- Release/publish tooling (`script/publish.ts`, `script/release/`,
  `script/reserve-package-names.ts`, `.github/workflows/publish*.yml`,
  `.github/workflows/release-github-action.yml`) — public npm/VS Code
  Marketplace/GitHub Release publishing.
- In-core cloud features: hosted auth (`opencode auth`), session
  **sharing**, and any sync/telemetry code living inside `core`/`cli`/
  `server` themselves (as opposed to whole packages). This is code surgery
  inside packages we're keeping, not a package deletion, and needs its own
  pass.
- `.changeset/` — AGENTS.md says changesets aren't used here; one stray file
  exists. Small, unrelated to cloud infra, cheap to clean up separately.
- 18 translated `README.*.md` files — bloat, not cloud-related.
- Root `dependencies`/`devDependencies` still likely carry other packages
  that were only ever used by a now-deleted package (e.g. Sentry, mail,
  billing, or drizzle-related catalog entries) — a full unused-dependency
  audit across the whole catalog wasn't done this pass; only entries
  provably unreferenced anywhere in the tree were removed
  (`@aws-sdk/client-s3`, `heap-snapshot-toolkit`, `sst`).
- `packages/cli/src/config/schema.ts` `SchemaURL` (`https://opencode.ai/v2/cli.json`)
  — config files still get a `$schema` pointing at an externally-hosted
  schema (previously generated into `packages/www/public/cli.json`, now a
  dangling generation step we removed from `script/generate.ts`). Editors
  can still resolve it against the live opencode.ai as long as that stays
  up; making config fully self-contained (e.g. shipping the schema locally
  and pointing `$schema` at a local path) is in-core surgery, not a package
  deletion — future pass.

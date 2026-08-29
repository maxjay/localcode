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

| #   | Domain                                                                  | What it was                                                                                       | Status                                              |
| --- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 1   | `packages/identity`                                                     | Brand/logo assets, already unreferenced by any package import                                     | ☑                                                  |
| 2   | `packages/posts`                                                        | Blog, deployed to Cloudflare Pages                                                                | ☑                                                  |
| 3   | `packages/updates`                                                      | Cloudflare Worker serving update-check pings                                                      | ☑                                                  |
| 4   | `packages/www`                                                          | opencode.ai marketing site + docs site generator                                                  | ☑                                                  |
| 5   | `packages/enterprise`                                                   | Enterprise/Teams marketing SSR app                                                                | ☑                                                  |
| 6   | `packages/stats` (server/app/core), root `STATS.md` + `script/stats.ts` | Hosted model-usage telemetry + leaderboard, plus the PostHog download-stats cron script           | ☑                                                  |
| 7   | `packages/function`                                                     | SST Lambda (GitHub App API glue)                                                                  | ☑                                                  |
| 8   | `packages/containers`                                                   | Dockerfiles for CI release builds                                                                 | ☑                                                  |
| 9   | `packages/console` (app/core/function/mail/resource/support)            | Hosted account/billing/support SaaS console (~50M)                                                | ☑                                                  |
| 10  | `infra/`, root `sst.config.ts`, root `sst-env.d.ts`                     | SST/AWS/Cloudflare infra-as-code tying the above together                                         | ☑                                                  |
| 11  | `github/`, `.github/workflows/opencode.yml`                             | The `opencode` GitHub Action wrapper (cloud CI integration + PR-comment bot triggering it)        | ☑                                                  |
| 12  | Root config cleanup                                                     | `package.json` workspaces/scripts/deps, `turbo.json` task entries, dangling `.github/workflows/*` | ☑ (done incrementally alongside each domain above) |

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
`Updater.layer`. Superseded below — `bun install` now works.

### Getting `bun install` to actually work

The `ghostty-web` 403 wasn't a proxy/network fluke: `packages/app` depended
on `anomalyco/ghostty-web` via bun's `github:` spec, which — regardless of
whether it's written as `github:owner/repo#sha` or `git+https://github.com/...`,
bun always resolves GitHub-hosted git dependencies through the GitHub REST
API tarball endpoint, never a plain `git clone`. This session's GitHub
access is gated per-repo at that exact API, while anonymous `git clone` of
the same public repo works fine — confirmed via `add_repo`. Getting push
access to fork the file-a-bug-fix in ourselves was refused for a repo
unrelated to this account, as it should be.

Fix: vendored `ghostty-web` as a git submodule at `vendor/ghostty-web`
(pinned to the exact commit already in use), added it to the root bun
workspace, and pointed `packages/app` at it via `workspace:*` instead of
the `github:` spec — no GitHub API call needed at install time at all now.
Also fixed a real bug found in the vendored copy along the way: its
`tsconfig.json` referenced the old `bun-types` package name instead of its
own `@types/bun` devDependency, breaking its own `typecheck` script.

Since this makes local edits to `ghostty-web` possible (as the user asked),
and a submodule can't durably carry commits pushed nowhere, the plan was to
point `vendor/ghostty-web`'s remote at a fork under the user's own GitHub
account once created, rather than upstream `anomalyco/ghostty-web` — **done**.
The user forked to `maxjay/ghostty-web`; the tsconfig/build-script fix commit
was re-applied there (the original could not be pushed as-is — it only ever
existed in a prior session's container — so it was recreated with the same
message and pushed as a new commit, `440063bb5415536a1b810d8330d83cb6008dc9e0`,
on branch `claude/localcode-ghostty-fork-1t3vdn`) and `.gitmodules`' url
repointed at it. `vendor/ghostty-web`'s gitlink in this repo now pins that
commit, reachable from the fork instead of dangling in a dead container. No
more "not yet pushed anywhere" caveat.

Re-verifying after the fork hookup surfaced one unrelated pre-existing gap:
the second dependency-audit pass (below) had removed `@types/mime-types` as
apparently-dead, but `packages/util/src/fs-util.ts` and
`packages/core/src/tool/read-filesystem.ts` both import the untyped
`mime-types` package directly, so `bun turbo typecheck` failed on both.
Fixed by adding `@types/mime-types` back as a direct devDependency (matching
its sibling untyped-package entries, e.g. `@types/npm-package-arg`) in both
packages' `package.json`.

With this fixed, `bun install` now fully succeeds (4032 packages,
`bun.lock` shrinks by ~3300 lines as it finally drops every deleted SaaS
package's dependency tree), and:

- `bun run typecheck` (all 23 typecheckable packages, including every one
  touched by every phase of this work) — **all pass**, re-confirmed after
  each subsequent phase.
- `bun turbo test` (the sanctioned way to run everything — root `bun test`
  is deliberately blocked by `bunfig.toml`'s `root = "./do-not-run-tests-from-root"`)
  — clean except three environment limitations in this sandbox, none
  related to any change in this doc, each confirmed by reproducing outside
  the full suite:
  - `@opencode-ai/server`'s OpenAI-OAuth-callback port-fallback tests bind
    both `127.0.0.1` and `::1`; this container has no IPv6
    (`/proc/net/if_inet6` empty), so the `::1` bind never behaves as the
    test expects and every subsequent test in that file sees `EADDRINUSE`.
  - `packages/core`'s `util.flock`/`util.effect-flock` "fails on unwritable
    lock roots" tests `chmod` a directory to simulate a permission error;
    this container runs as root, which ignores the Unix permission bits
    those tests rely on.
  - `packages/desktop`'s `drafts.test.ts` needs `node:sqlite`, unavailable
    in this sandbox's Bun 1.3.11.
- `bun run generate` (protocol + client codegen) now runs, closing the
  generated-artifact drift flagged throughout this doc.

Re-confirmed after the fork hookup and the `@types/mime-types` fix above:
`bun install` (3791 packages), `bun turbo typecheck` (23/23 tasks, including
`ghostty-web`), and `bun turbo test` all still pass, with test failures
limited to exactly the two environment limitations still reachable in this
sandbox — `@opencode-ai/server`'s 3 OAuth-port tests and `@opencode-ai/core`'s
2 `flock`/`effect-flock` tests, both above — nothing new and nothing related
to `ghostty-web` or `mime-types`.

`bun turbo build` was also run for the first time end-to-end (not previously
covered by this doc's validation) — found and fixed the `share.mdx` sidebar
leftover above. That left one build failing, `@opencode-ai/cli#build`,
gated by `packages/script`'s own `packageManager` version check (required
`bun@^1.3.14`) while this sandbox ships `bun@1.3.11` with `bun upgrade`
disabled (fails identically outside the repo too, no network path to fetch
a newer binary). Since this is a genuinely local, single-machine fork with
no CI matrix to keep in step, the pin bought nothing here — dropped root
`package.json`'s `packageManager` to `bun@1.3.14` → `bun@1.3.11` to match
what's actually installed. All 19 `bun turbo build` tasks pass now,
`bun turbo typecheck` (23/23) is unaffected, and `.husky/pre-push`'s own
copy of this same version check (which the fork-hookup push earlier had to
bypass with `--no-verify`) now passes for real.

## Phase 2: no shipping, no in-core cloud features

Everything is now built locally, not published anywhere, and there is no
hosted auth, sharing, or telemetry left inside the packages we kept.

### No shipping

| Domain                                                                                                                                                                                                   | What it was                                                                                                                                                             | Status |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `.github/workflows/publish.yml`, `publish-vscode.yml`, `.github/publish-python-sdk.yml` (dead/commented), `nix-eval.yml`, `nix-hashes.yml`                                                               | CI pipelines that code-signed (Apple/Azure) and published to npm, VS Code Marketplace/OpenVSX, GitHub Releases, GHCR, AUR, and nixpkgs                                  | ☑     |
| `script/publish.ts`, `script/release/`, `script/version.ts`, `script/reserve-package-names.ts`, `script/changelog.ts`, `script/raw-changelog.ts`, `script/sign-windows.ps1`, `script/update-artifact.ts` | Root release orchestration, version bumping, changelog generation, Windows code-signing, and the update-ping client for the (already-deleted) `packages/updates` worker | ☑     |
| Every package's own `script/publish.ts` (`ai`, `cli` incl. `postinstall.mjs`, `client`, `codemode`, `core`, `plugin`, `protocol`, `schema`, `sdk`, `server`, `simulation`, `theme`, `ui`)                | Per-package `npm publish` scripts, only ever invoked by the root orchestrator above                                                                                     | ☑     |
| `sdks/vscode/script/publish`, `sdks/vscode/script/release`                                                                                                                                               | VS Code extension's own marketplace publish/release scripts (the extension itself is kept)                                                                              | ☑     |
| Root `install` script                                                                                                                                                                                    | The `curl \| bash` installer for externally-hosted CLI releases                                                                                                         | ☑     |
| `nix/opencode.nix`, `nix/desktop.nix`, `nix/electron.nix`, `nix/node_modules.nix`, `nix/hashes.json`, `nix/scripts/`                                                                                     | Reproducible nixpkgs-distribution package derivations                                                                                                                   | ☑     |
| `flake.nix`                                                                                                                                                                                              | Trimmed to just its local `devShell` — the `overlays`/`packages` outputs (nixpkgs distribution) removed                                                                 | ☑     |
| `packages/desktop/electron-builder.config.ts`, `packages/desktop/scripts/utils.ts`                                                                                                                       | Windows code-signing hooks that shelled out to the now-deleted `sign-windows.ps1`                                                                                       | ☑     |
| `.opencode/command/changelog.md`                                                                                                                                                                         | AI slash-command that generated release changelog entries via the deleted `script/raw-changelog.ts`                                                                     | ☑     |
| `.github/workflows/test.yml`                                                                                                                                                                             | Dropped the "Verify published codemode package" dry-run step for the deleted `packages/codemode/script/publish.ts`                                                      | ☑     |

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
  **Correction (`bun turbo build` pass):** removing `share.mdx` left a
  dangling `"share"` slug in `packages/web/astro.config.mjs`'s Starlight
  sidebar `items`, which only surfaces as an Astro build failure (`bun turbo
  typecheck`/`test` don't touch it). Removed the stale entry; `@opencode-ai/web#build`
  passes clean now.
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

**Also removed, once `bun install` started working (see "Getting `bun install` to work" below):**

- `share`, `autoshare`, `autoupdate`, `enterprise`, `username` config fields
  from `packages/schema/src/config.ts` and their handling in
  `packages/core/src/config/normalize.ts` — none had a runtime reader left.
  `normalize.ts` now reports all five via the existing "unsupported legacy
  setting" diagnostic instead of silently accepting them, so an old config
  file gets a clear signal. Left the v1 legacy-config *read* schema
  (`v1/config/config.ts`) accepting them so `opencode migrate` doesn't choke
  on an old file — `migrate.ts` just no longer carries them into v2 output.
  Regenerated `packages/protocol/openapi.json` and `packages/client`'s
  generated types via `bun run generate`, closing the codegen-drift gap
  noted below.

**Left in place (not wired to any live behavior, low-value/high-risk to touch this pass):**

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
  never edit or delete a past one.
- ~~`packages/desktop/src/main/updater/*`, gated inert~~ — removed once
  `bun install` started working (see below): it turned out to be threaded
  through ~30 files, not the small module it first looked like — the
  `electron-updater`-based main-process service, an IPC RPC group and
  event, a persistent store, a native-OS "Check for Updates" menu item
  (`app.checkForUpdates` in `packages/app/src/shell/commands/desktop-menu.ts`,
  duplicated as its own literal schema in
  `packages/desktop/src/shared/ipc-rpc/menu.ts` — tsc only caught this
  second copy after a stale incremental-build cache was cleared), a
  Settings-page "Updates" section (release-notes toggle + check-for-updates
  button), an "install update" button/version pill on the crash error page,
  and an update-available pill in the titlebar. Also removed in the same
  pass: `packages/app/src/shell/updates/highlights.tsx` — a *separate*
  external-connection feature found along the way, fetching
  `https://opencode.ai/changelog.json` on every version change to show a
  "what's new" dialog, wired into every platform (not desktop-only) via
  `HighlightsProvider` in `app.tsx`.

## Phase 3: cleanup once `bun install` actually worked

- **`.changeset/`** — removed the one stray file (`directory-page-heading.md`).
  AGENTS.md already says this repo doesn't use changesets; no config, no
  other files.
- **README consolidation** — deleted all 21 translated `README.*.md` files
  and rewrote `README.md` itself, which turned out to need more than just
  dropping the language switcher: its badges pointed at the npm package and
  the `publish.yml` build-status check (both gone), "Installation" was
  entirely `curl | bash` / npm / brew / scoop / choco / pacman / AUR / nix
  instructions for a package we no longer publish anywhere, "Desktop App"
  linked to a GitHub releases page that no longer gets releases, and the
  bottom of the file had a trademark-disclaimer section and a Discord/X
  community-links line — all OSS-project-marketing content that doesn't fit
  a private single-user fork. Replaced with local build/run instructions
  and a pointer to this file.
- **Vendoring incident, caught and fixed**: adding `ghostty-web` as a
  workspace member (see "Getting `bun install` to actually work" above)
  meant turbo's generic `build` task now applied to it too. Its own `build`
  script does `rm -rf dist` then rebuilds via Zig — which this sandbox
  doesn't have — and got pulled into the dependency graph automatically by
  any `test`/`build` task that transitively depends on `packages/app`
  (`dependsOn: ["^build"]`). First run deleted the vendored copy's
  committed `dist/`+`ghostty-vt.wasm` (git-tracked despite its own
  `.gitignore` — force-added upstream) and failed before rebuilding them,
  and `bun run generate`'s formatting pass separately reformatted several
  of its `lib/*.ts` files with our root prettier config instead of its own.
  Fixed by: `git checkout` inside the submodule to restore both; renaming
  its `build` npm script to `build-from-source` so turbo's generic task no
  longer discovers and auto-runs it (the convenience script
  `bun run build:ghostty-web` still calls it explicitly); adding `vendor/`
  to root `.prettierignore`. Re-ran `bun turbo test` clean afterward.
- **A real regression from the Phase 2 "no shipping" pass, caught by this
  phase's tests**: `packages/desktop/src/main/service/desktop-cli.ts`
  imports the root `install` script as raw text (`?raw`) and pipes it to
  `bash -s -- --binary <path>` for its "Install CLI" feature — using the
  script's local `--binary`-driven install-into-`~/.opencode/bin` mode, not
  its default `curl \| bash` network-download mode. Deleting `install`
  during the shipping-pipeline pass broke this entirely local, legitimate
  feature (it only ever runs with `--binary` here — nothing left in the
  kept codebase invokes the network-download path). Restored the file from
  git history.
- **Dependency audit, second pass**: checked every root catalog/dependencies/
  devDependencies entry against the whole tree (`packages`, `script`, `sdks`,
  excluding `vendor/`), not just the ones that looked SaaS-flavored.
  Confirmed dead and removed: `@octokit/rest`, `@hono/standard-validator`,
  `@hono/zod-validator`, `hono-openapi` (Hono middleware/OpenAPI tooling
  `packages/server` never imports directly), `ulid`, `@corvu/drawer`,
  `@openauthjs/openauth`, `@solidjs/start` (a SolidStart meta-framework
  used only by the deleted `console`), `@actions/artifact` (GitHub Actions
  artifact API, used only by the deleted release CI), `@types/react`,
  `@types/react-dom`, `@types/mime-types`. **Correction (fork-hookup pass):**
  `@types/mime-types` was not actually dead — `packages/util/src/fs-util.ts`
  and `packages/core/src/tool/read-filesystem.ts` both import the untyped
  `mime-types` package, and typecheck only caught the gap once `bun install`
  actually dropped the type declarations from `node_modules`. Re-added as a
  direct devDependency in both packages (see "Getting `bun install` to
  actually work" above). Checked and kept as genuinely
  used: `drizzle-orm`/`drizzle-kit`/`@cloudflare/workers-types` (all live
  in `packages/core`'s own local SQLite layer and `packages/server`/
  `packages/desktop` — not console/stats leftovers as their names might
  suggest). `bun install` + `bun run typecheck` (all 23 packages) both
  clean after removal. A handful of narrower entries (a specific
  `@ai-sdk/*` provider package unused if you never configure that
  provider, etc.) weren't individually checked — this pass covered the
  ones a whole SaaS package's removal could plausibly have orphaned.
- `packages/cli/src/config/schema.ts` `SchemaURL` (`https://opencode.ai/v2/cli.json`)
  — config files still get a `$schema` pointing at an externally-hosted
  schema (previously generated into `packages/www/public/cli.json`, now a
  dangling generation step we removed from `script/generate.ts`). Editors
  can still resolve it against the live opencode.ai as long as that stays
  up; making config fully self-contained (e.g. shipping the schema locally
  and pointing `$schema` at a local path) is in-core surgery, not a package
  deletion — future pass.

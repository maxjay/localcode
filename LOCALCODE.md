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

### In-core cloud/auth/share code (in progress)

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

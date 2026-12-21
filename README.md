# Vigil — Overnight Automated Test Hardening

[![Vigil SonarQube Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=maanuu5_vigil&metric=alert_status)](https://sonarcloud.io/summary/overall?id=maanuu5_vigil)
[![Demo Target Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=maanuu5_vigil-demo-target&metric=alert_status)](https://sonarcloud.io/summary/overall?id=maanuu5_vigil-demo-target)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Even when your tests pass and show 85%+ code coverage, subtle bugs (`>=` instead of `>`, flipped `&&`/`||`) and unexpected inputs (`"*/0"`, `NaN`) still slip through.

**Vigil** runs while you sleep to find those blind spots, write missing tests in an isolated sandbox, prove each test actually catches a bug, and hand you a safe review branch plus a plain-English **Morning Edition** newspaper report (`runs/morning-edition.html`)—without ever editing your application code.

Built for the **WeMakeDevs x Sonar x Future AGI Night Shift Hackathon** using **Omega** (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`), **Tirion** (`tirion --prompt`), and **SonarQube Cloud**.

---

## How Vigil Works

```text
1. Find Weak Spots (Scanner)
   └─► Runs StrykerJS + fast-check fuzzing + target SonarQube Cloud hotspot ranking
       Saves everything in a crash-safe SQLite work queue

2. Filter & Prioritize (Omega Triage)
   └─► Uses fast structured JSON triage (Groq first, then Gemini / OpenRouter :free)
       Skips harmless noise and remembers past mistakes in Omega SqliteMemoryStore

3. Write Tests Safely (Headless Tirion + Omega Sandbox)
   └─► Spawns `tirion --prompt` inside a temporary Git worktree (`inheritEnv: false`)
       Never receives tokens/secrets and never edits `main`

4. Verify Everything (4 Local Checks + Final SonarQube Gate)
   ├─► Check 1: Safety Lock — only test files changed (`src/` is untouched)
   ├─► Check 2: Full Vitest test suite still passes
   ├─► Check 3: Scoped Stryker re-run proves the new test catches the fault
   ├─► Check 4: TypeScript typecheck (`tsc --noEmit`) passes
   └─► End of Shift: Runs `@sonar/scan` + polls SonarQube Cloud on `vigil/<run-id>`

5. Wake Up to the Morning Edition
   └─► Publishes `runs/morning-edition.html` + `runs/morning-report.md`
       Shows verified fixes, flagged real bugs, stumped items, and a 1-click merge command
```

### Core Safety Rules

- **Never edits `main` directly:** Verified test commits land on a dedicated branch (`vigil/<run-id>`) for you to review and merge (`git merge --no-ff`).
- **Hard `src/` safety lock:** Any edit outside test files is automatically rejected and reverted. Real source bugs are quarantined under **Needs Your Eyes** instead of edited silently.
- **Fail-closed SonarQube Gate:** Local commits stay `pending_gate` until `@sonar/scan` uploads coverage and SonarQube Cloud returns `"OK"` on the target project (`TARGET_SONAR_PROJECT_KEY`). If scanning is unconfigured or fails, Vigil marks the shift **merge-blocked**.
- **Zero repeated work after a crash:** Every step is checkpointed in SQLite and Omega workflow state. After `SIGKILL` or `Ctrl+C`, `vigil resume` cleans leftover worktrees and picks up only the interrupted item.
- **Zero leaked secrets & safe quota limits:** Headless Tirion never receives `SONARQUBE_TOKEN`, `GROQ_API_KEY`, `GITHUB_TOKEN`, or webhook URLs. Exhausted free-tier models rotate immediately (`0ms` stall) and stop cleanly if all providers run out.

---

## Quickstart

**Prerequisites:** Node.js `>=22.18.0`, Git, and **Tirion CLI** (`tirion --version`) installed.

```bash
git clone https://github.com/maanuu5/vigil.git
cd vigil
npm install
cd demo-target && npm install && cd ..

cp .env.example .env
# Add free-tier keys you want to use (GEMINI_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY)
# plus SonarQube settings (SONARQUBE_ORG, TARGET_SONAR_PROJECT_KEY, SONARQUBE_TOKEN)

npm run build
```

### Common Commands

```bash
# Run a quick 2-item smoke test against demo-target
node --env-file=.env dist/cli.js run --target ./demo-target --fuzz --max-items 2

# Run a full 6.5-hour unattended night shift (default caps: 6.5h, 250 calls, 45 calls/hr)
node --env-file=.env dist/cli.js run --target ./demo-target --fuzz

# Check progress or regenerate reports anytime
node dist/cli.js status --target ./demo-target
node --env-file=.env dist/cli.js report --target ./demo-target

# Open the Morning Edition report in your browser
node dist/cli.js open --file runs/morning-edition.html
```

---

## Environment Variables

Copy [`.env.example`](.env.example) to `.env` (never commit `.env`):

| Variable | Purpose | Behavior |
| --- | --- | --- |
| `GEMINI_API_KEY` | Primary free-tier key for code test writing (`OMEGA_PRIMARY_MODEL`, `OMEGA_SECONDARY_MODEL`, `OMEGA_FALLBACK_MODELS`). | Rotates automatically across configured models on quota/404 limits. |
| `OPENROUTER_API_KEY` | Free-tier worker fallback (`OMEGA_FALLBACK_MODEL`, clamped strictly to `$0` `openrouter/free` or `*:free` models). | Takes over seamlessly if Gemini daily quota runs out. |
| `GROQ_API_KEY` | Optional fast triage-only key (`OMEGA_TRIAGE_MODEL`). | Used **first** for Omega Triage so Gemini/OpenRouter stay reserved for Tirion; never passed into Tirion's sandbox. |
| `TARGET_SONAR_PROJECT_KEY` | SonarQube Cloud project key for the target codebase (`maanuu5_vigil-demo-target`). | Drives hotspot prioritization and end-of-shift Quality Gate. Unset/missing blocks merge readiness (`mergeReady=false`). |
| `SONARQUBE_ORG` | SonarQube Cloud organization (`maanuu5`, or `SONAR_ORGANIZATION`). | Required for SonarQube Cloud API & scanner uploads. |
| `SONARQUBE_TOKEN` | SonarQube Cloud token (`SONAR_TOKEN` alias supported). | Passed only to `@sonar/scan` and API polling; hidden from Tirion sandboxes. |
| `DISCORD_WEBHOOK_URL` / `SLACK_WEBHOOK_URL` | Optional morning summary notification. | Skipped silently if left empty. |

### Target SonarQube Setup & Scope

Vigil separates SonarQube analysis for Vigil itself ([`sonar-project.properties`](sonar-project.properties) -> [`maanuu5_vigil`](https://sonarcloud.io/project/overview?id=maanuu5_vigil)) from the target codebase it guards ([`demo-target/sonar-project.properties`](demo-target/sonar-project.properties) -> [`maanuu5_vigil-demo-target`](https://sonarcloud.io/project/overview?id=maanuu5_vigil-demo-target)).

**What a green Target Quality Gate proves:**
- Because Vigil forbids modifying `src/**`, overnight commits touch only `tests/**`.
- A green gate proves the new overnight test files add zero issues or code smells, Vitest `lcov.info` measures updated line coverage across `src/**`, and the whole target project meets SonarQube Cloud thresholds. It does not claim to audit new production code, since production code is intentionally locked.

---

## Judge Pull-the-Plug Test (`SIGKILL` Recovery)

Judges can verify crash safety in either of two ways (cross-platform on macOS, Linux, and Windows):

### 1. Automated `SIGKILL` Integration Test

Spawns a real worker process, sends `SIGKILL` mid-item #2, checks SQLite WAL state and the leftover worktree, restarts, and verifies item #1 is not repeated:

```bash
npx vitest run tests/crash-recovery.test.ts
```

### 2. Manual CLI Kill & Resume

```bash
# 1. Start a short run and kill it mid-item (Ctrl+C or kill -9 <pid>)
node --env-file=.env dist/cli.js run --target ./demo-target --max-items 5 --cooldown-sec 5

# 2. Check saved SQLite state
node dist/cli.js status --target ./demo-target

# 3. Resume — cleans orphaned worktrees and continues without repeating finished items
node --env-file=.env dist/cli.js resume --target ./demo-target --max-items 5 --cooldown-sec 5
```

Or run the one-command crash simulation:

```bash
node --env-file=.env dist/cli.js demo-crash --target ./demo-target
```

---

## Verified 6.5-Hour Unattended Run (`runs/`)

The committed [`runs/`](runs/) directory contains our full unattended **6h 32m** shift (`vigil-2026-12-20T12-37-12`, `$0.00` Free Tier) on `demo-target`:

- **SonarQube Prioritization:** Matched `5/5` target files on `maanuu5_vigil-demo-target`; `32/32` kills landed in SonarQube-prioritized files (`cron-matcher.ts`, `pricing-engine.ts`, `semver-range.ts`).
- **Results:** Bug-catch rate improved from **52.2% to 55.4%** (`522` -> `554` of `1,000` mutants), with **32 verified test commits** landed on branch [`vigil/vigil-2026-12-20T12-37-12`](https://github.com/maanuu5/vigil/tree/vigil/vigil-2026-12-20T12-37-12) (`0` `src/` edits), `20` possible real bugs flagged (`18` mutants + `2` fuzz crashes), `18` equivalent skips, `47` escalated items, and `3` provider failovers across Groq, Gemini, and OpenRouter `:free`.
- **Target Quality Gate:** `@sonar/scan` analyzed commit `473f727` (`analysisId: da5c17b3-c7bd-4c94-9325-1135065b7238`) -> **OK** (`85.1%` coverage, `0` bugs, `0` vulnerabilities, `0` code smells, `0` security hotspots).
- **Files:** [`runs/morning-edition.html`](runs/morning-edition.html) · [`runs/morning-report.md`](runs/morning-report.md) · [`runs/night-shift.log`](runs/night-shift.log) · [`runs/night-shift.jsonl`](runs/night-shift.jsonl)

---

## Test Coverage & SonarQube Status

- **Typecheck & Tests:** `npm run typecheck && npm run test:coverage` — **18 test files, 55 passing tests**, **90.06% statement / 90.13% line coverage**.
- **Vigil Repo Quality Gate:** [`maanuu5_vigil`](https://sonarcloud.io/project/overview?id=maanuu5_vigil) (**PASSED**, `0` open issues).
- **Demo Target Quality Gate:** [`maanuu5_vigil-demo-target`](https://sonarcloud.io/project/overview?id=maanuu5_vigil-demo-target) (**PASSED**, `0` open issues, `85.1%` coverage).

---

## AI Tools & Engineering Disclosure

Vigil was engineered with **Tirion CLI** (`v0.5.0.983` with `/config vortex`), **SonarQube Cloud**, **Omega** (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`), **StrykerJS**, **`fast-check`**, and **Vitest**:

- **SonarQube fixes in commit history:**
  - [`0518e0f`](https://github.com/maanuu5/vigil/commit/0518e0f) — Replaced a backtracking regex (`typescript:S8786`) in [`src/integrations/sonarqube.ts`](src/integrations/sonarqube.ts) with linear slash trimming and fixed failover counting in [`src/report/generator.ts`](src/report/generator.ts).
  - [`dbe4451`](https://github.com/maanuu5/vigil/commit/dbe4451) — Resolved `localeCompare` sorting, unused variables, Cognitive Complexity `< 15`, and cross-platform worktree symlink support in [`src/workspace/git.ts`](src/workspace/git.ts).
  - [`57d232e`](https://github.com/maanuu5/vigil/commit/57d232e) — Replaced em-dash regex patterns with literal string replacements in [`src/report/edition/plain-language.ts`](src/report/edition/plain-language.ts).
- **Core modules built and verified:**
  - [`src/integrations/sonar-gate.ts`](src/integrations/sonar-gate.ts) ([`bbc0f8f`](https://github.com/maanuu5/vigil/commit/bbc0f8f)) — Target `@sonar/scan` upload, Compute Engine polling, and fail-closed Quality Gate verification.
  - [`src/agents/verifier.ts`](src/agents/verifier.ts) & [`src/state/store.ts`](src/state/store.ts) — 4-Gate Verifier and Node 22 WAL SQLite state tracking.
  - [`src/pacing/rate-limiter.ts`](src/pacing/rate-limiter.ts) ([`87b22d5`](https://github.com/maanuu5/vigil/commit/87b22d5), [`d363733`](https://github.com/maanuu5/vigil/commit/d363733)) — Groq-first triage routing and zero-stall multi-provider failover.
  - [`src/report/edition/`](src/report/edition/) ([`f2c65d1`](https://github.com/maanuu5/vigil/commit/f2c65d1)) — Plain-English broadsheet *Morning Edition* renderer and XSS/ANSI sanitizer.

## License

[MIT](LICENSE)

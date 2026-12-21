# Vigil — Overnight Automated Test Hardening

[![Vigil SonarQube Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=maanuu5_vigil&metric=alert_status)](https://sonarcloud.io/summary/overall?id=maanuu5_vigil)
[![Demo Target Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=maanuu5_vigil-demo-target&metric=alert_status)](https://sonarcloud.io/summary/overall?id=maanuu5_vigil-demo-target)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Your tests pass and line coverage looks healthy, yet subtle logic bugs (`>=` instead of `>`, flipped `&&`/`||`) and odd edge-case inputs (`"*/0"`, `NaN`) still slip past.

**Vigil** works while you sleep. It finds those blind spots, writes targeted tests inside an isolated sandbox, proves each test catches a real fault, and delivers a safe review branch plus a plain-English **Morning Edition** newspaper ([`runs/morning-edition.html`](runs/morning-edition.html))—while keeping your application source code locked.

Built for the **WeMakeDevs x Sonar x Future AGI Night Shift Hackathon** with **Tirion**, **Omega**, and **SonarQube Cloud**.

[How it works](#how-it-works) · [Quickstart](#quickstart) · [Configuration](#configuration) · [Run evidence](#run-evidence) · [Pull-the-plug test](#pull-the-plug-test) · [How it was built](#how-it-was-built)

### Snapshot: Latest Unattended Shift

| Ran unattended | Tests added | Bug-catch rate | `src/` edits | Flagged for you | Target SonarQube gate |
| --- | --- | --- | --- | --- | --- |
| **6h 32m** | **32 verified commits** | **52.2% → 55.4%** | **0** | **20 possible bugs** | **OK** (`85.1%` coverage) |

Full logs, commits, and metrics are in [Run evidence](#run-evidence).

---

## How it works

| Step | What happens | Powered by |
| --- | --- | --- |
| **1. Scan** | Seeds surviving boundary/logic faults (mutants), fuzzes pure functions for crashes, and ranks target files by SonarQube hotspots into a crash-safe SQLite queue. | StrykerJS, `fast-check`, SonarQube Cloud |
| **2. Triage** | Filters harmless noise and suspected real bugs before spending coding calls, and recalls past failures from memory. | Omega (`runJson` + `SqliteMemoryStore`), Groq / Gemini / OpenRouter `:free` |
| **3. Write** | Authors one focused test at a time inside a temporary Git worktree with secrets stripped (`inheritEnv: false`). | Headless Tirion (`tirion --prompt`) + Omega `LocalSandbox` |
| **4. Verify** | Runs four local checks per commit, then runs an end-of-shift SonarQube scan and Quality Gate check on the review branch. | Diff Guard, Vitest, StrykerJS, `tsc`, `@sonar/scan` |
| **5. Report** | Publishes an interactive broadsheet report, Markdown brief, and optional Discord/Slack morning digest. | [`runs/morning-edition.html`](runs/morning-edition.html), [`runs/morning-report.md`](runs/morning-report.md) |

**The four local checks every new test must pass before landing on `vigil/<run-id>`:**
1. **Safety lock:** Only test files changed (`src/` is untouched).
2. **Full suite:** Every existing Vitest test still passes.
3. **Proof:** A scoped StrykerJS re-run confirms the new test catches the planted bug (or reproduces the fuzz crash).
4. **Typecheck:** `tsc --noEmit` passes cleanly.

### Safety rules

- **Never edits `main`:** Verified tests commit to a dedicated branch (`vigil/<run-id>`) for explicit morning review (`git merge --no-ff`).
- **Hard `src/` lock:** Any edit outside test files is rejected and reverted. Suspected real bugs are quarantined in **Needs Your Eyes** instead of edited silently.
- **Fail-closed SonarQube gate:** Local kills stay `pending_gate` until `@sonar/scan` uploads coverage and SonarQube Cloud returns `OK`. If scanning is unconfigured or fails, the shift stays **merge-blocked** (`mergeReady=false`).
- **Zero repeated work after a crash:** Every step is saved in WAL SQLite and Omega workflow checkpoints. After `SIGKILL` or `Ctrl+C`, `resume` prunes leftover worktrees and continues only the interrupted item.
- **Secrets stay isolated:** Headless Tirion never receives `SONARQUBE_TOKEN`, `GROQ_API_KEY`, `GITHUB_TOKEN`, or webhook URLs. Exhausted free-tier models rotate immediately (`0ms` stall) and stop cleanly (`STOPPED_QUOTA_EXHAUSTED`) if all providers run out.

---

## Quickstart

**Prerequisites:** Node.js `>=22.18.0`, Git, and **Tirion CLI** (`tirion --version`).

```bash
git clone https://github.com/maanuu5/vigil.git
cd vigil
npm install
cd demo-target && npm install && cd ..

cp .env.example .env
# Add your keys (see Configuration below)

npm run build
```

Run Vigil:

```bash
# Quick 2-item smoke test with property fuzzing
node --env-file=.env dist/cli.js run --target ./demo-target --fuzz --max-items 2

# Full unattended overnight shift (defaults: 6.5h wall-clock cap, 250 calls, 45 calls/hr)
node --env-file=.env dist/cli.js run --target ./demo-target --fuzz

# Inspect saved state, regenerate reports, or open the Morning Edition
node dist/cli.js status --target ./demo-target
node --env-file=.env dist/cli.js report --target ./demo-target
node dist/cli.js open --file runs/morning-edition.html
```

---

## Configuration

Copy [`.env.example`](.env.example) to `.env` (gitignored; zero secrets committed):

| Variable | What it's for |
| --- | --- |
| `GEMINI_API_KEY` | Primary free-tier key for coding tests. Rotates across `OMEGA_PRIMARY_MODEL`, `OMEGA_SECONDARY_MODEL`, and `OMEGA_FALLBACK_MODELS` on quota or model errors. |
| `OPENROUTER_API_KEY` | Worker fallback when Gemini hits daily quota limits. Strictly restricted to `$0` models (`openrouter/free` or `*:free`). |
| `GROQ_API_KEY` | Optional fast triage key (`OMEGA_TRIAGE_MODEL`). Preferred first for Omega Triage so Gemini and OpenRouter stay free for Tirion; never passed to Tirion's sandbox. |
| `TARGET_SONAR_PROJECT_KEY` | Dedicated SonarQube Cloud project key for the guarded repo (`maanuu5_vigil-demo-target`). Drives triage priority and the end-of-shift gate; if unset, the shift stays merge-blocked. |
| `SONARQUBE_ORG`, `SONARQUBE_TOKEN` | Required for target SonarQube API queries and `@sonar/scan` uploads (`SONAR_TOKEN` alias supported). Hidden from Tirion sandboxes. |
| `DISCORD_WEBHOOK_URL`, `SLACK_WEBHOOK_URL` | Optional morning digest webhooks (skipped quietly if empty). |

### SonarQube projects & scope

| Project | Covers | Config |
| --- | --- | --- |
| [`maanuu5_vigil`](https://sonarcloud.io/project/overview?id=maanuu5_vigil) | Vigil's own codebase (`src/`, `tests/`) | [`sonar-project.properties`](sonar-project.properties) |
| [`maanuu5_vigil-demo-target`](https://sonarcloud.io/project/overview?id=maanuu5_vigil-demo-target) | The target codebase Vigil guards | [`demo-target/sonar-project.properties`](demo-target/sonar-project.properties) |

**What a green target gate proves:** Because Vigil forbids edits to `src/**`, overnight commits land strictly inside `tests/**`. A green gate verifies those new tests introduce zero issues or code smells, refreshes Vitest `lcov` coverage across `src/**`, and confirms the target project passes SonarQube Cloud's Quality Gate. It does not audit new production code, since production code stays locked.

---

## Run evidence

The [`runs/`](runs/) folder contains one complete unattended shift on `demo-target` (`$0.00` free tier):

| Item | Result |
| --- | --- |
| **Shift** | `vigil-2026-12-20T12-37-12` · `6h 32m` active (`6h 34m` total) |
| **Bug-catch rate** | `52.2%` → `55.4%` (`522` → `554` of `1,000` mutants caught) |
| **Tests added** | `32` verified commits on [`vigil/vigil-2026-12-20T12-37-12`](https://github.com/maanuu5/vigil/tree/vigil/vigil-2026-12-20T12-37-12), `0` `src/` edits |
| **Where kills landed** | `cron-matcher.ts`, `pricing-engine.ts`, `semver-range.ts` (`32/32` kills prioritized by SonarQube `5/5` matched files) |
| **Flagged for review** | `20` possible real bugs (`18` from mutants, `2` from fuzz crashes) |
| **Skipped / stumped** | `18` harmless changes skipped · `47` items stumped after two tries |
| **Quota handling** | `3` rate-limit failovers across Groq, Gemini, and OpenRouter `:free` |
| **Target Quality Gate** | **OK** (`analysisId: da5c17b3-c7bd-4c94-9325-1135065b7238` on commit `473f727`: `85.1%` coverage, `0` bugs, `0` vulnerabilities, `0` code smells, `0` hotspots) |

- **Artifacts:** [`runs/morning-edition.html`](runs/morning-edition.html) · [`runs/morning-report.md`](runs/morning-report.md) · [`runs/night-shift.log`](runs/night-shift.log) · [`runs/night-shift.jsonl`](runs/night-shift.jsonl)
- **Test suite:** `npm run typecheck && npm run test:coverage` → **18 test files, 55 passing tests**, **90.06% statement / 90.13% line coverage** (CI & Vigil SonarQube gate: **PASSED**, `0` open issues).

---

## Pull-the-plug test

Interrupt Vigil mid-job and it resumes without repeating finished work (works on macOS, Linux, and Windows):

### 1. Automated `SIGKILL` integration test

Spawns a real worker process, sends `SIGKILL` during item #2, verifies saved WAL state and the leftover worktree, restarts, and confirms item #1 is not repeated:

```bash
npx vitest run tests/crash-recovery.test.ts
```

### 2. Manual CLI kill and resume

```bash
# Start a short run, then kill it mid-item (Ctrl+C or kill -9 <pid>)
node --env-file=.env dist/cli.js run --target ./demo-target --max-items 5 --cooldown-sec 5

# Inspect saved state
node dist/cli.js status --target ./demo-target

# Resume: prunes leftover worktrees and continues without repeating completed items
node --env-file=.env dist/cli.js resume --target ./demo-target --max-items 5 --cooldown-sec 5
```

Or run the one-command crash simulation:

```bash
node --env-file=.env dist/cli.js demo-crash --target ./demo-target
```

---

## How it was built

- **Primary build tool:** **Tirion CLI** (`v0.5.0.983` with `/config vortex`) and **SonarQube Cloud**.
- **Runtime stack:** **Omega** (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`), StrykerJS, `fast-check`, Vitest, and Node 22 native SQLite (`node:sqlite`).
- **AI disclosure:** Built with Tirion (`v0.5.0.983`), Gemini (debugging, test audits, and Morning Edition UI), and Claude (architecture/planning prompts).
- **SonarQube fixes in commit history:**
  - [`0518e0f`](https://github.com/maanuu5/vigil/commit/0518e0f) — Replaced a backtracking regex (`typescript:S8786`) in [`src/integrations/sonarqube.ts`](src/integrations/sonarqube.ts) with linear slash trimming and fixed failover counting in [`src/report/generator.ts`](src/report/generator.ts).
  - [`dbe4451`](https://github.com/maanuu5/vigil/commit/dbe4451) — Resolved `localeCompare` sorting, unused variables, Cognitive Complexity `< 15`, and cross-platform worktree symlink support in [`src/workspace/git.ts`](src/workspace/git.ts).
  - [`57d232e`](https://github.com/maanuu5/vigil/commit/57d232e) — Replaced em-dash regex patterns with literal string replacements in [`src/report/edition/plain-language.ts`](src/report/edition/plain-language.ts).
- **Core subsystems:**
  - [`src/integrations/sonar-gate.ts`](src/integrations/sonar-gate.ts) ([`bbc0f8f`](https://github.com/maanuu5/vigil/commit/bbc0f8f)) — Target `@sonar/scan` upload, Compute Engine polling, and fail-closed Quality Gate checks.
  - [`src/agents/verifier.ts`](src/agents/verifier.ts) & [`src/state/store.ts`](src/state/store.ts) — 4-check verifier and WAL SQLite state store.
  - [`src/pacing/rate-limiter.ts`](src/pacing/rate-limiter.ts) ([`87b22d5`](https://github.com/maanuu5/vigil/commit/87b22d5), [`d363733`](https://github.com/maanuu5/vigil/commit/d363733)) — Groq-first triage routing and zero-stall multi-provider failover.
  - [`src/report/edition/`](src/report/edition/) ([`f2c65d1`](https://github.com/maanuu5/vigil/commit/f2c65d1)) — Monochrome broadsheet *Morning Edition* renderer and XSS/ANSI sanitizer.

## License

[MIT](LICENSE)

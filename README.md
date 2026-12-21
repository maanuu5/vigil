# Vigil: Overnight Automated Test Hardening

[![Vigil SonarQube Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=maanuu5_vigil&metric=alert_status)](https://sonarcloud.io/summary/overall?id=maanuu5_vigil)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Companion Site](https://img.shields.io/badge/Companion_Site-vigil--xi--lovat.vercel.app-111111)](https://vigil-xi-lovat.vercel.app/)

Your tests are green and line coverage looks fine, yet small logic bugs (`>=` instead of `>`, flipped `&&` or `||`) and weird inputs (`"*/0"`, `NaN`) still make it past CI.

**Vigil** runs while you sleep. It tracks down those blind spots, writes missing tests inside an isolated worktree, proves each new test catches a real fault, and leaves you a separate review branch along with a plain-English **Morning Edition** report ([`runs/morning-edition.html`](runs/morning-edition.html)). Your app code stays untouched.

Built for the **WeMakeDevs x Sonar x Future AGI Night Shift Hackathon** with **Tirion**, **Omega**, and **SonarQube Cloud**. Companion quickstart & walkthrough: [vigil-xi-lovat.vercel.app](https://vigil-xi-lovat.vercel.app/).

[Companion site](https://vigil-xi-lovat.vercel.app/) · [How it works](#how-it-works) · [Quickstart](#quickstart) · [Configuration](#configuration) · [Run evidence](#run-evidence) · [Pull-the-plug test](#pull-the-plug-test) · [How it was built](#how-it-was-built)

### Snapshot from the latest overnight shift

| Ran unattended | Tests added | Bug-catch rate | `src/` edits | Flagged for you | Target SonarQube gate |
| --- | --- | --- | --- | --- | --- |
| **6h 32m** | **32 verified commits** | **52.2% → 55.4%** | **0** | **20 possible bugs** | **OK** (`85.1%` coverage) |

Full numbers and logs are in [Run evidence](#run-evidence).

---

## How it works

| Step | What happens | Powered by |
| --- | --- | --- |
| **1. Scan** | Seeds surviving boundary and logic faults (mutants), fuzzes pure functions for crashes, and sorts target files by SonarQube hotspots into a SQLite queue. | StrykerJS, `fast-check`, SonarQube Cloud |
| **2. Triage** | Drops harmless noise, flags suspected real bugs early, and recalls past failed tries from memory. | Omega (`runJson` + `SqliteMemoryStore`), Groq / Gemini / OpenRouter `:free` |
| **3. Write** | Writes one test at a time in a temporary Git worktree with API tokens and webhooks stripped (`inheritEnv: false`). | Headless Tirion (`tirion --prompt`) + Omega `LocalSandbox` |
| **4. Verify** | Runs four local checks per commit, then scans the review branch with SonarQube Cloud at the end of the shift. | Diff Guard, Vitest, StrykerJS, `tsc`, `@sonar/scan` |
| **5. Report** | Writes an open-layout newspaper report, a Markdown summary, and an optional Discord/Slack alert. | [`runs/morning-edition.html`](runs/morning-edition.html), [`runs/morning-report.md`](runs/morning-report.md) |

Every new test has to pass four checks before it reaches `vigil/<run-id>`:
1. **Safety lock:** Only test files changed (`src/` is untouched).
2. **Full suite:** Every existing Vitest test still passes.
3. **Real proof:** A scoped StrykerJS re-run shows the new test actually catches the fault (or reproduces the fuzz crash).
4. **Typecheck:** `tsc --noEmit` passes.

### Safety rules

- **Never touches `main`:** Verified tests go to a separate branch (`vigil/<run-id>`) so you can inspect and merge when ready (`git merge --no-ff`).
- **Hard `src/` lock:** Any edit outside test files is rejected and reverted. If the agent suspects a bug in `src/`, it leaves your code alone and puts a note in **Needs Your Eyes**.
- **Fail-closed SonarQube gate:** Local commits wait in `pending_gate` until `@sonar/scan` uploads coverage and SonarQube Cloud returns `OK`. If scanning is unconfigured or fails, the shift stays merge-blocked.
- **No repeated work after a crash:** Every step is saved in WAL SQLite and Omega workflow checkpoints. If the process is killed mid-run, `resume` cleans up leftover worktrees and continues only the item that was cut short.
- **Secrets stay out of sandboxes:** Headless Tirion never gets `SONARQUBE_TOKEN`, `GROQ_API_KEY`, `GITHUB_TOKEN`, or webhook URLs. Free-tier rate limits trigger immediate failover, and if every model runs out, the run exits cleanly (`STOPPED_QUOTA_EXHAUSTED`).

---

## Quickstart

You need Node.js `>=22.18.0`, Git, and the **Tirion CLI** (`tirion --version`).

```bash
git clone https://github.com/maanuu5/vigil.git
cd vigil
npm install
cd demo-target && npm install && cd ..

cp .env.example .env
# Add your keys (see Configuration below)

npm run build
```

Run it:

```bash
# Quick 2-item smoke test with property fuzzing
node --env-file=.env dist/cli.js run --target ./demo-target --fuzz --max-items 2

# Full unattended overnight shift (defaults: 6.5h cap, 250 calls, 45 calls/hr)
node --env-file=.env dist/cli.js run --target ./demo-target --fuzz

# Check saved progress, rebuild the reports, or open the Morning Edition
node dist/cli.js status --target ./demo-target
node --env-file=.env dist/cli.js report --target ./demo-target
node dist/cli.js open --file runs/morning-edition.html
```

---

## Configuration

Copy [`.env.example`](.env.example) to `.env` (gitignored so no secrets ever get committed):

| Variable | What it's for |
| --- | --- |
| `GEMINI_API_KEY` | Primary free-tier key for writing tests. Rotates across `OMEGA_PRIMARY_MODEL`, `OMEGA_SECONDARY_MODEL`, and `OMEGA_FALLBACK_MODELS` on quota or model errors. |
| `OPENROUTER_API_KEY` | Backup if Gemini hits its daily limit. Restricted to `$0` models (`openrouter/free` or `*:free`). |
| `GROQ_API_KEY` | Optional fast triage key (`OMEGA_TRIAGE_MODEL`). Tried first for Omega Triage so Gemini and OpenRouter stay free for Tirion. Never passed into Tirion's sandbox. |
| `TARGET_SONAR_PROJECT_KEY` | SonarQube Cloud project key for the codebase under test (`maanuu5_vigil-demo-target`). Drives triage order and the end-of-shift gate. If unset, the shift stays merge-blocked. |
| `SONARQUBE_ORG`, `SONARQUBE_TOKEN` | Used for SonarQube API queries and `@sonar/scan` uploads (`SONAR_TOKEN` works too). Kept out of Tirion sandboxes. |
| `DISCORD_WEBHOOK_URL`, `SLACK_WEBHOOK_URL` | Optional morning summary alert. Skipped if left blank. |

### SonarQube projects

| Project | Covers | Config |
| --- | --- | --- |
| [`maanuu5_vigil`](https://sonarcloud.io/project/overview?id=maanuu5_vigil) | Vigil's own code (`src/`, `tests/`) | [`sonar-project.properties`](sonar-project.properties) |
| [`maanuu5_vigil-demo-target`](https://sonarcloud.io/project/overview?id=maanuu5_vigil-demo-target) | The target codebase Vigil guards | [`demo-target/sonar-project.properties`](demo-target/sonar-project.properties) |

**What a green target gate actually proves:** Because Vigil cannot touch `src/**`, overnight commits only add or update files under `tests/**`. A green gate checks that the new tests add zero issues or code smells, refreshes Vitest `lcov` coverage on `src/**`, and confirms the overall target project clears SonarQube Cloud's thresholds. It does not audit newly written production code, because production code stays locked.

---

## Run evidence

The [`runs/`](runs/) folder holds the output from a full unattended shift on `demo-target` (`$0.00` free tier):

| Item | Result |
| --- | --- |
| **Shift** | `vigil-2026-12-20T12-37-12` · `6h 32m` active (`6h 34m` total) |
| **Bug-catch rate** | `52.2%` → `55.4%` (`522` → `554` of `1,000` mutants caught) |
| **Tests added** | `32` verified commits on [`vigil/vigil-2026-12-20T12-37-12`](https://github.com/maanuu5/vigil/tree/vigil/vigil-2026-12-20T12-37-12), `0` `src/` edits |
| **Where kills landed** | `cron-matcher.ts`, `pricing-engine.ts`, `semver-range.ts` (`32/32` kills ranked by SonarQube `5/5` matched files) |
| **Flagged for review** | `20` possible real bugs (`18` from mutants, `2` from fuzz crashes) |
| **Skipped / stumped** | `18` harmless changes skipped · `47` items stumped after two tries |
| **Quota handling** | `3` rate-limit failovers across Groq, Gemini, and OpenRouter `:free` |
| **Target Quality Gate** | **OK** (`analysisId: da5c17b3-c7bd-4c94-9325-1135065b7238` on commit `473f727`: `85.1%` coverage, `0` bugs, `0` vulnerabilities, `0` code smells, `0` hotspots) |

- **Artifacts:** [`runs/morning-edition.html`](runs/morning-edition.html) · [`runs/morning-report.md`](runs/morning-report.md) · [`runs/night-shift.log`](runs/night-shift.log) · [`runs/night-shift.jsonl`](runs/night-shift.jsonl)
- **Test suite:** `npm run typecheck && npm run test:coverage` passes **18 test files, 55 tests**, with **90.06% statement / 90.13% line coverage** (CI & Vigil SonarQube gate: **PASSED**, `0` open issues).

---

## Pull-the-plug test

Kill Vigil mid-run and it picks back up without repeating finished work (tested on macOS, Linux, and Windows):

### 1. Automated `SIGKILL` test

Starts a real worker process, sends `SIGKILL` during item #2, checks saved WAL state and the leftover worktree, restarts, and verifies item #1 is not run again:

```bash
npx vitest run tests/crash-recovery.test.ts
```

### 2. Manual CLI kill and resume

```bash
# Start a short run, then kill it mid-item (Ctrl+C or kill -9 <pid>)
node --env-file=.env dist/cli.js run --target ./demo-target --max-items 5 --cooldown-sec 5

# Check saved SQLite state
node dist/cli.js status --target ./demo-target

# Resume: removes leftover worktrees and skips finished items
node --env-file=.env dist/cli.js resume --target ./demo-target --max-items 5 --cooldown-sec 5
```

Or run the built-in single-command crash simulation:

```bash
node --env-file=.env dist/cli.js demo-crash --target ./demo-target
```

---

## How it was built

- **Main build tool:** **Tirion CLI** (`v0.5.0.983` with `/config vortex`) and **SonarQube Cloud**.
- **Runtime stack:** **Omega** (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`), StrykerJS, `fast-check`, Vitest, and Node 22 native SQLite (`node:sqlite`).
- **AI disclosure:** Built with Tirion (`v0.5.0.983`), Gemini (debugging, test audits, and the Morning Edition UI), and Claude (architecture and planning prompts).
- **SonarQube fixes in commit history:**
  - [`0518e0f`](https://github.com/maanuu5/vigil/commit/0518e0f): Replaced a backtracking regex (`typescript:S8786`) in [`src/integrations/sonarqube.ts`](src/integrations/sonarqube.ts) with linear slash trimming and fixed failover counting in [`src/report/generator.ts`](src/report/generator.ts).
  - [`dbe4451`](https://github.com/maanuu5/vigil/commit/dbe4451): Fixed `localeCompare` sorting, unused variables, Cognitive Complexity `< 15`, and cross-platform worktree symlinks in [`src/workspace/git.ts`](src/workspace/git.ts).
  - [`57d232e`](https://github.com/maanuu5/vigil/commit/57d232e): Replaced em-dash regexes with literal string replacements in [`src/report/edition/plain-language.ts`](src/report/edition/plain-language.ts).
- **Core subsystems:**
  - [`src/integrations/sonar-gate.ts`](src/integrations/sonar-gate.ts) ([`bbc0f8f`](https://github.com/maanuu5/vigil/commit/bbc0f8f)): Target `@sonar/scan` upload, Compute Engine polling, and the fail-closed Quality Gate.
  - [`src/agents/verifier.ts`](src/agents/verifier.ts) and [`src/state/store.ts`](src/state/store.ts): The four-check verifier and WAL SQLite state store.
  - [`src/pacing/rate-limiter.ts`](src/pacing/rate-limiter.ts) ([`87b22d5`](https://github.com/maanuu5/vigil/commit/87b22d5), [`d363733`](https://github.com/maanuu5/vigil/commit/d363733)): Groq-first triage routing and zero-stall multi-provider failover.
  - [`src/report/edition/`](src/report/edition/) ([`f2c65d1`](https://github.com/maanuu5/vigil/commit/f2c65d1)): The Morning Edition renderer and its XSS/ANSI sanitizer.

## License

[MIT](LICENSE)

# Vigil — Autonomous Overnight Mutation Testing & Property Fuzzing

[![Vigil SonarQube Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=maanuu5_vigil&metric=alert_status)](https://sonarcloud.io/summary/overall?id=maanuu5_vigil)
[![Demo Target Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=maanuu5_vigil-demo-target&metric=alert_status)](https://sonarcloud.io/summary/overall?id=maanuu5_vigil-demo-target)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Vigil** is an autonomous overnight test-hardening system built on **Omega** (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`) and **headless Tirion** (`tirion --prompt`), backed by **SonarQube Cloud** (`maanuu5_vigil` for Vigil itself, and `maanuu5_vigil-demo-target` via `TARGET_SONAR_PROJECT_KEY` for the target codebase).

While you sleep, Vigil discovers surviving boundary/logic mutants via **StrykerJS**, uncovers edge-case runtime crashes via **`fast-check` property fuzzing**, prioritizes files using **target SonarQube hotspot & issue telemetry**, triages noise with Omega structured JSON (`runJson`), authors minimal targeted Vitest tests inside isolated Git worktrees via sandboxed headless Tirion, and enforces a **4-Gate Deterministic Verifier** plus a **fail-closed end-of-shift SonarQube Quality Gate** before declaring the shift review branch merge-ready. Every shift finishes by publishing ***Vigil Morning Edition*** (`runs/morning-edition.html`) and `runs/morning-report.md`.

> **Preview Screenshot Slot:** Open `runs/morning-edition.html` with `node dist/cli.js open` and save a front-page capture to `docs/morning-edition.png` (`![Vigil Morning Edition](docs/morning-edition.png)`).

---

## Architecture

```text
[Boot / Crash Recovery (reconcile.ts)]
   └─► Clean orphaned worktrees + re-queue ONLY interrupted item (0 repeated work)
         │
         ▼
[1. Scanner (scanner.ts + sonarqube.ts + stryker.ts + fuzzer.ts)]
   └─► Baseline Vitest coverage + StrykerJS mutants + fast-check shrunk crashes
   └─► Target SonarQube (TARGET_SONAR_PROJECT_KEY) hotspot/issue prioritization (+SONAR_TARGET_MISMATCH check)
         │  (Unified SQLite work_items queue: kind = 'mutant' | 'fuzz_crash')
         ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ FOR EACH item inside Omega defineWorkflow + atomic checkpoints              │
│                                                                             │
│ [2. Triage (triage.ts)]       ──► Omega runJson filters equivalent noise    │
│ [3. Author (author.ts)]       ──► Headless Tirion in LocalSandbox           │
│                                   (inheritEnv: false) + worktree + memory   │
│ [4. Verifier (verifier.ts)]   ──► Gate 1: Diff Guard (test files only)     │
│                                   Gate 2: Full Vitest suite green         │
│                                   Gate 3: Scoped Stryker kill / fuzz ref    │
│                                   Gate 4: TypeScript check (tsc --noEmit)   │
│                                                                             │
│   PASS ──► commit & cherry-pick to vigil/<run-id> (sonarStatus=pending_gate)│
│   FAIL ──► store failure lesson in Omega SqliteMemoryStore (max 2 tries)    │
└─────────────────────────────────────────────────────────────────────────────┘
         │  (Quota exhaustion -> bounded fast-check pass -> STOPPED_QUOTA_EXHAUSTED)
         ▼
[5. Target Quality Gate (sonar-gate.ts)]
   └─► Shift worktree Vitest lcov coverage + sonar-scanner -> poll /api/ce/task
   └─► Query /api/qualitygates/project_status?analysisId=... -> OK promotes 'passed' & mergeReady=true
         │
         ▼
[Morning Report Publisher (report/generator.ts + edition/*)]
   └─► runs/morning-edition.html + runs/morning-report.md + optional Discord/Slack webhook
```

### Core Safety Invariants

1. **Never modifies `main` directly:** Verified test commits land on a dedicated review branch (`vigil/<run-id>`) for explicit morning merge (`git merge --no-ff`).
2. **Hard `src/` Diff Guardrail:** Rejects and reverts any patch touching non-test files. If Tirion diagnoses a genuine production bug, Vigil quarantines it as `bug_suspected` in **Flagged for Human Review**.
3. **Fail-Closed SonarQube Gate:** `verifier.ts` never marks a commit `sonarPassed: true` prematurely. Verified kills remain `pending_gate` until `runShiftSonarQualityGate` runs `@sonar/scan` against the shift branch worktree and polls `analysisId` Quality Gate status `"OK"`. If `TARGET_SONAR_PROJECT_KEY` is unset, credentials are missing, scanning fails, or the gate returns `ERROR`, Vigil fails closed and marks the shift **merge-blocked** (`mergeReady: false`).
4. **Zero Repeated Completed Work:** WAL SQLite state + Omega workflow checkpoints ensure `SIGKILL` recovery re-queues only the interrupted item.
5. **Secret Isolation & Quota Circuit Breaker:** Headless Tirion executes under Omega `LocalSandbox({ inheritEnv: false })` so `SONARQUBE_TOKEN`, `GITHUB_TOKEN`, and webhooks never leak to workers. Daily quota exhaustion (`429`) and deprecated/missing model errors (`404`) fail over across configured free-tier models (`OMEGA_PRIMARY_MODEL` -> `OMEGA_SECONDARY_MODEL` -> `OMEGA_FALLBACK_MODELS`) with `0ms` idle stall, then run a bounded non-LLM fuzzing pass and exit cleanly as `STOPPED_QUOTA_EXHAUSTED`.

---

## 30-Second Quickstart

**Prerequisites:** Node.js `>=22.18.0`, Git, Tirion CLI (`tirion --version`), and dependencies installed in both the root repo and `demo-target/`.

```bash
git clone https://github.com/maanuu5/vigil.git
cd vigil
npm install
cd demo-target && npm install && cd ..

cp .env.example .env
# Fill GEMINI_API_KEY, OMEGA_SECONDARY_MODEL / OMEGA_FALLBACK_MODELS (or OPENROUTER_API_KEY),
# SONARQUBE_ORG, TARGET_SONAR_PROJECT_KEY=maanuu5_vigil-demo-target, and SONARQUBE_TOKEN.

npm run build
```

Run an overnight (or bounded) test-hardening shift against `demo-target/` with property fuzzing enabled:

```bash
node --env-file=.env dist/cli.js run --target ./demo-target --fuzz --max-hours 6.5 --cooldown-sec 45
```

Inspect status, regenerate reports, or open the interactive *Vigil Morning Edition* broadsheet:

```bash
node dist/cli.js status --target ./demo-target
node --env-file=.env dist/cli.js report --target ./demo-target
node dist/cli.js open --file runs/morning-edition.html
```

---

## Environment Variables & Target SonarQube Gate Setup

Vigil separates SonarQube analysis for Vigil itself ([sonar-project.properties](sonar-project.properties), `maanuu5_vigil`) from the target repository under test ([demo-target/sonar-project.properties](demo-target/sonar-project.properties), `maanuu5_vigil-demo-target`):

| Variable | Purpose | Fail-Closed / Behavior |
| --- | --- | --- |
| `TARGET_SONAR_PROJECT_KEY` | Dedicated SonarQube Cloud project key for the target codebase (e.g., `maanuu5_vigil-demo-target`). | Overrides root `SONARQUBE_PROJECT_KEY`; falls back to `<target>/sonar-project.properties` if omitted. If no target key resolves, end-of-shift gate marks **merge-blocked** (`UNCONFIGURED`, `mergeReady=false`). |
| `SONARQUBE_ORG` | SonarQube Cloud organization key (`maanuu5`, alias `SONAR_ORGANIZATION`). | Required for project/scanner uploads on SonarQube Cloud. |
| `SONARQUBE_TOKEN` | SonarQube Cloud token (`SONAR_TOKEN` alias supported). Passed via env to `@sonar/scan` (`SONAR_TOKEN`) and REST API polling; never passed to Tirion sandboxes. | If missing when `TARGET_SONAR_PROJECT_KEY` is set, gate fails closed with `FAILED_TO_RUN` and blocks merge. |
| `GEMINI_API_KEY` | Free-tier Google AI Studio API key (`OMEGA_PRIMARY_MODEL`, `OMEGA_SECONDARY_MODEL`, `OMEGA_FALLBACK_MODELS`). | Exhausted/404 models rotate immediately with `0ms` idle stall; total exhaustion triggers non-LLM fuzz fallback + `STOPPED_QUOTA_EXHAUSTED`. |
| `OPENROUTER_API_KEY` | Optional free-tier fallback provider (`OMEGA_FALLBACK_MODEL`). | Added cleanly to provider failover rotation after primary models. |

### Target Triage & Quality Gate Flow — What a Green Gate Proves

1. **Before mutations (Triage):** Vigil queries `TARGET_SONAR_PROJECT_KEY` (`/api/measures/component_tree`, `/api/issues/search`, `/api/hotspots/search`), normalizes monorepo and sub-path prefixes (`normalizeSonarPath`), boosts mutant priority for complex/low-coverage/issue-laden files (`+50` hotspot bonus + `+10` per open issue), and logs `SONAR_TARGET_MISMATCH` if zero target files match.
2. **During verification (`verifier.ts`):** Passing the 4 local gates records `sonarPassed: false, sonarStatus: "pending_gate"`. Failed attempts and `bug_suspected` quarantines stay `sonarStatus: "not_run"`.
3. **End of shift (`sonar-gate.ts`):** Vigil checks out the shift branch in an isolated worktree, generates Vitest `coverage/lcov.info`, uploads via `@sonar/scan` passing `sonar.javascript.lcov.reportPaths` & `sonar.typescript.lcov.reportPaths`, polls `/api/ce/task?id=<ceTaskId>` until completion, and fetches `/api/qualitygates/project_status?analysisId=<analysisId>`. Only `"OK"` marks pending commits `passed` and `mergeReady: true`.

> **Honest Scope Note — What a Green Target Gate Verifies:**
> Because Vigil's Diff Guard forbids modifying `src/**`, every overnight commit lands exclusively inside test files (`tests/**`), and SonarQube applies a smaller rule set to test code than to production code. Therefore:
> - **What it DOES prove:** The test files authored overnight introduce zero new test issues/smells, the overall `demo-target` project meets all SonarQube Cloud Quality Gate thresholds on the shift branch commit, and Vitest `lcov.info` accurately reports updated line coverage across `src/**`.
> - **What it DOES NOT claim:** Auditing newly authored production source code (because Vigil intentionally refuses to alter `src/**`).

---

## Judge Pull-the-Plug Verification (`SIGKILL` Recovery)

Vigil includes an automated real child-process `SIGKILL` integration test that kills a live worker mid-item #2, asserts intermediate WAL state and orphaned worktree existence, restarts, and verifies `0` repeated work on completed item #1:

```bash
npx vitest run tests/crash-recovery.test.ts
```

To verify pull-the-plug recovery manually from the CLI (works on Linux, macOS, and Windows):

```bash
# 1. Start a live shift and interrupt mid-item (Ctrl+C or kill -9 <pid>)
node --env-file=.env dist/cli.js run --target ./demo-target --max-items 5 --cooldown-sec 5

# 2. Inspect preserved durable state before resuming
node dist/cli.js status --target ./demo-target

# 3. Resume — cleans orphaned worktrees and continues without repeating completed items
node --env-file=.env dist/cli.js resume --target ./demo-target --max-items 5 --cooldown-sec 5
```

Or run the automated single-command crash simulation:

```bash
node --env-file=.env dist/cli.js demo-crash --target ./demo-target
```

---

## Committed Overnight Shift Baseline (Pre-Fix Archive in `runs/`)

The committed [runs/](runs/) directory currently archives our first unattended 6h 32m hackathon run (`vigil-2026-12-19T05-18-41`, **10:48:41 AM – 17:20:59 IST**, **$0.00 Free Tier**) prior to decoupling `TARGET_SONAR_PROJECT_KEY` and capping free-tier quota backoffs:

- **Baseline & Fixes (Hours 1–4):** `1,000` Stryker mutants (`52.2%` baseline) + `12` shrunk `fast-check` crashes seeded (`490` total). **`33` surviving mutants killed** (`32` mutants + `1` fuzz regression) committed on [`vigil/vigil-2026-12-19T05-18-41`](https://github.com/maanuu5/vigil/tree/vigil/vigil-2026-12-19T05-18-41) (`44` Vitest assertions passing cleanly), lifting mutation score to **`55.4%` (`+3.2%`)**, alongside `10` quarantined `bug_suspected` items, `1` equivalent skip, and `17` escalations across `72` Tirion sessions (`10,508,680` cached/trimmed input tokens, `0` Diff Guard violations).
- **Post-Fix Verification Run:** Verified end-to-end against `maanuu5_vigil-demo-target` (`5/5` target files matched in Triage, real `ceTaskId` polling, real `analysisId` Quality Gate `"OK"`, and `0ms` quota/model failover).
- **Full Post-Fix Overnight Command:** See the Quickstart run command below to execute and commit the final clean post-fix overnight edition into `runs/`.
- **Artifacts:** [runs/night-shift.log](runs/night-shift.log) · [runs/night-shift.jsonl](runs/night-shift.jsonl) · [runs/morning-report.md](runs/morning-report.md) · [runs/morning-edition.html](runs/morning-edition.html).

---

## Quality & Testing

- **Test Suite:** `npm run typecheck && npm run test:coverage` — **`18` test files, `52` passing tests**, **`90.06%` statement / `90.21%` line coverage** (`tests/crash-recovery.test.ts`, `tests/sonar-gate.test.ts`, `tests/sonarqube-and-scanner.test.ts`, `tests/rate-limiter.test.ts`, `tests/workflow.test.ts`, and `tests/author-and-verifier.test.ts`).
- **Vigil CI & Quality Gate:** [https://sonarcloud.io/project/overview?id=maanuu5_vigil](https://sonarcloud.io/project/overview?id=maanuu5_vigil) (**PASSED**, `0` open issues).
- **Demo Target Quality Gate:** [https://sonarcloud.io/project/overview?id=maanuu5_vigil-demo-target](https://sonarcloud.io/project/overview?id=maanuu5_vigil-demo-target) (**PASSED**, indexed `demo-target/src/**` metrics + Vitest `lcov` coverage).

---

## Concrete Tirion & SonarQube Engineering Evidence

Vigil uses **Omega** (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`) for workflow checkpoints/triage/memory and **Tirion CLI** (`v0.5.0.983`) inside isolated git worktrees, verified by deterministic **StrykerJS**, **Vitest**, **`fast-check`**, **`tsc`**, and **SonarQube Cloud** gates:

- **SonarQube Cloud defects caught & resolved in Vigil:**
  - [`0518e0f`](https://github.com/maanuu5/vigil/commit/0518e0f) — Replaced a super-linear backtracking regex (`typescript:S8786`) in `normalizeSonarPath` ([src/integrations/sonarqube.ts](src/integrations/sonarqube.ts)) with linear `stripTrailingSlashes`, and fixed `"google -> google-2"` failover counting in [src/report/generator.ts](src/report/generator.ts).
  - [`dbe4451`](https://github.com/maanuu5/vigil/commit/dbe4451) — Fixed SonarQube maintainability findings (`localeCompare` deterministic sorting, unused variables, Cognitive Complexity `< 15`) and cross-platform worktree symlink (`junction` on Windows vs `dir` on macOS/Linux) in [src/workspace/git.ts](src/workspace/git.ts).
- **Core subsystems engineered & debugged with Tirion + SonarQube + Omega:**
  - End-of-shift target scanner & Compute Engine gate polling ([src/integrations/sonar-gate.ts](src/integrations/sonar-gate.ts), [`bbc0f8f`](https://github.com/maanuu5/vigil/commit/bbc0f8f)).
  - Fail-closed 4-Gate Verifier & WAL SQLite schema ([src/agents/verifier.ts](src/agents/verifier.ts), [src/state/store.ts](src/state/store.ts)).
  - Per-provider quota exhaustion & `404` model failover circuit breaker ([src/pacing/rate-limiter.ts](src/pacing/rate-limiter.ts), [`87b22d5`](https://github.com/maanuu5/vigil/commit/87b22d5)).
  - Monochrome broadsheet *Morning Edition* renderer & ANSI sanitizer ([src/report/edition/](src/report/edition/), [`635d422`](https://github.com/maanuu5/vigil/commit/635d422)).

## License

[MIT](LICENSE)

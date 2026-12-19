# Vigil — Autonomous Overnight Mutation Testing & Property Fuzzing

[![SonarQube Cloud Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=maanuu5_vigil&metric=alert_status)](https://sonarcloud.io/summary/overall?id=maanuu5_vigil)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Vigil** is an autonomous overnight test-hardening system built on **Omega** (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`) and **headless Tirion** (`tirion --prompt`), backed by **SonarQube Cloud** (`maanuu5_vigil`).

While you sleep, Vigil discovers surviving boundary/logic mutants via **StrykerJS** and edge-case runtime crashes via **`fast-check` property fuzzing**, triages noise with Omega structured JSON (`runJson`), authors minimal targeted Vitest tests inside isolated Git worktrees via sandboxed headless Tirion, and enforces a **4-Gate Deterministic Verifier** before cherry-picking commits onto a morning review branch. Every shift finishes by publishing ***Vigil Morning Edition*** (`runs/morning-edition.html`) and `runs/morning-report.md`.

> **Preview Screenshot Slot:** Open `runs/morning-edition.html` with `node dist/cli.js open` and save a front-page capture to `docs/morning-edition.png` (`![Vigil Morning Edition](docs/morning-edition.png)`).

---

## Architecture

```text
[Boot / Crash Recovery (reconcile.ts)]
   └─► Clean orphaned worktrees + re-queue ONLY interrupted item (0 repeated work)
         │
         ▼
[1. Scanner (scanner.ts + sonarqube.ts + stryker.ts + fuzzer.ts)]
   └─► StrykerJS baseline + fast-check shrunk crashes + SonarQube hotspot ranking
         │  (Unified SQLite work_items queue: kind = 'mutant' | 'fuzz_crash')
         ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ FOR EACH item inside Omega defineWorkflow + atomic checkpoints          │
│                                                                         │
│ [2. Triage (triage.ts)]       ──► Omega runJson filters equivalent noise│
│ [3. Author (author.ts)]       ──► Headless Tirion in LocalSandbox       │
│                                   (inheritEnv: false) + worktree + memory│
│ [4. Verifier (verifier.ts)]   ──► Gate 1: Diff Guard (test files only) │
│                                   Gate 2: Full Vitest suite green     │
│                                   Gate 3: Scoped Stryker kill / fuzz ref│
│                                   Gate 4: TypeScript check (tsc --noEmit)│
│                                                                         │
│   PASS ──► commit & cherry-pick to vigil/<run-id>                       │
│   FAIL ──► store failure lesson in Omega SqliteMemoryStore (max 2 tries)│
└─────────────────────────────────────────────────────────────────────────┘
         │
         ▼
[Morning Report Publisher (report/generator.ts + edition/*)]
   └─► runs/morning-edition.html + runs/morning-report.md + optional Discord/Slack webhook
```

### Core Safety Invariants

1. **Never modifies `main` directly:** Verified test commits land on a dedicated review branch (`vigil/<run-id>`) for explicit morning merge (`git merge --no-ff`).
2. **Hard `src/` Diff Guardrail:** Rejects and reverts any patch touching non-test files. If Tirion diagnoses a genuine production bug, Vigil quarantines it as `bug_suspected` in **Flagged for Human Review**.
3. **Zero Repeated Completed Work:** WAL SQLite state + Omega workflow checkpoints ensure `SIGKILL` recovery re-queues only the interrupted item.
4. **Secret Isolation:** Headless Tirion executes under Omega `LocalSandbox({ inheritEnv: false })` — `SONARQUBE_TOKEN`, `GITHUB_TOKEN`, and webhook URLs are never exposed to the worker environment.

---

## 30-Second Quickstart

**Prerequisites:** Node.js `>=22.18.0`, Git, Tirion CLI (`tirion --version`), and dependencies installed in both the root repo and `demo-target/`.

```bash
git clone https://github.com/maanuu5/vigil.git
cd vigil
npm install
cd demo-target && npm install && cd ..

cp .env.example .env
# Fill GEMINI_API_KEY (and optional OPENROUTER_API_KEY / SONARQUBE_* / DISCORD_WEBHOOK_URL)

npm run build
```

Run an overnight (or bounded) test-hardening shift against `demo-target/` with property fuzzing enabled:

```bash
node --env-file=.env dist/cli.js run --target ./demo-target --fuzz --max-hours 6.5 --cooldown-sec 45
```

Inspect status, regenerate reports, or open the interactive *Vigil Morning Edition* broadsheet:

```bash
node dist/cli.js status --target ./demo-target
node dist/cli.js report --target ./demo-target
node dist/cli.js open --file runs/morning-edition.html
```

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

## Verified 6h 32m Unattended Shift Results

Our full unattended hackathon run (`vigil-2026-12-19T05-18-41`, committed under [runs/](runs/)) ran continuously from **10:48:41 AM to 17:20:59 IST** (`6h 32m`, exited `budget_stopped` on the `6.5h` wall-clock cap, **$0.00 Free Tier**):

- **Baseline Scan:** `1,000` Stryker mutants instrumented (`52.2%` baseline mutation score, `478` surviving) + `12` shrunk `fast-check` property crashes seeded (`490` total queued).
- **Verified Fixes (Hours 1–4):** **`33` surviving mutants killed** (`32` mutants + `1` fuzz regression) and committed cleanly to branch [`vigil/vigil-2026-12-19T05-18-41`](https://github.com/maanuu5/vigil/tree/vigil/vigil-2026-12-19T05-18-41) (`44` Vitest assertions passing cleanly on branch), raising mutation score to **`55.4%` (`+3.2%`)**.
- **Telemetry & Honesty:** `61` distinct resolved items (`33` killed, `10` `fuzz_crash` items quarantined as `bug_suspected` for human review, `1` equivalent skipped, `17` escalated after 2 attempts) across `72` headless Tirion sessions (`10,508,680` cached/trimmed input tokens, `0` Diff Guard violations). Across Hours 5–7, Google's 500-RPD free-tier daily quota was exhausted and handled gracefully with `117` logged `429` backoffs until the `6.5h` wall-clock stop.
- **Artifacts:** [runs/night-shift.log](runs/night-shift.log) · [runs/night-shift.jsonl](runs/night-shift.jsonl) · [runs/morning-report.md](runs/morning-report.md) · [runs/morning-edition.html](runs/morning-edition.html).

---

## Quality & Testing

- **Test Suite:** `npm run typecheck && npm run test:coverage` (`17` test files, `46` tests, >90% statement coverage).
- **SonarQube Cloud Dashboard:** [https://sonarcloud.io/project/overview?id=maanuu5_vigil](https://sonarcloud.io/project/overview?id=maanuu5_vigil) (default quality gate **PASSED**, `0` open issues).

---

## Transparent AI Tool Disclosure

Vigil itself uses **Omega** (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`) for agent orchestration/triage/memory and **Tirion CLI** (`v0.5.0.983`) as the sandboxed test-authoring worker, paired with deterministic TypeScript tooling (**StrykerJS**, **Vitest**, **`fast-check`**, **`tsc`**, and **SonarQube Cloud**) for all verification gates and report generation. This repository was authored with AI-assisted pair engineering and reviewed/tested end-to-end against real CLI, git, SQLite, and CI runs.

## License

[MIT](LICENSE)

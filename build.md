# `Vigil` — Complete Engineering Blueprint (`build.md`)

> **For the Local Coding Agent (Tirion):** This file is the single source of truth for building, testing, and shipping **Vigil** (an autonomous overnight mutation-testing and property-fuzzing test-hardening system) for the **WeMakeDevs × Sonar × Future AGI Night Shift Hackathon (Dec 17–23, 2026)**. Read the entire specification before writing code. Build strictly **one phase at a time**, keep every function small and testable, never weaken SonarQube rules, and verify all tests pass before moving to the next phase.

## 1. Hackathon Context, Hard Rules & Scoring Rubric

### Event Metadata

* **Event:** Night Shift — Build AI agents that work while you sleep (`https://www.wemakedevs.org/hackathons/nightshift`)
* **Sponsors:** **Sonar** (Tirion + SonarQube Cloud) and **Future AGI** (Omega)
* **Window:** Thu, Dec 17, 2026 (12:01 AM IST) → Wed, Dec 23, 2026 (11:59 PM IST)
* **Deliverables Required to Qualify:**
  1. Public GitHub repository created during the hackathon, with an open-source license (MIT), complete `README.md`, `.env.example`, and zero committed secrets.
  2. Built primarily with **Tirion** and connected to **SonarQube Cloud** with the **default quality gate PASSING** on `main` (weakening or altering the quality gate is prohibited).
  3. Agents running on **Omega** (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory` — **never** install anything from `@omega/*`).
  4. Genuine **6+ hour unattended run** executed during the hackathon with timestamped logs committed under `runs/`. (Interacting with the agents mid-run resets the clock; faked logs or `sleep()`-only padding cause disqualification.)
  5. Passes the **pull-the-plug test**: killing the process mid-job (`SIGKILL` / `Ctrl+C` / closing terminal) and restarting resumes from the last saved step without repeating completed work. **Judges run this test themselves on finalists.**
  6. Demo video (3 minutes or less) showing Tirion building the project with SonarQube checks, agents working, the pull-the-plug test, and the Morning Report.
  7. Completed feedback form on Tirion and Omega.

### Prize Tracks & 100-Point Scorecard

All three cash tracks use the same 100-point rubric:

* **Best Use of Both Tools:** $1,500 (highest total score)
* **Best Use of Tirion:** $1,000 (highest Sonar score)
* **Best Use of Omega:** $1,000 (highest Future AGI score)
* **Bonus — Best Morning Report:** AirPods 5 per team member (judged on clarity, usefulness, **honesty about failures**, and readability)
* **Bonus — Best Social Media Post:** Keychron mechanical keyboard (post on X tagging `@SonarSource @FutureAGI_ @WeMakeDevs` and LinkedIn tagging `Sonar`, `Future AGI`, `WeMakeDevs` before close)
* **Bonus Draw — Apple HomeView:** Star `github.com/future-agi/omega` before close

| Criterion | Points | Judge | How `Vigil` Maximizes It |
| ----- | ----- | ----- | ----- |
| **Tirion & SonarQube Usage** | 25 | Sonar | Built from commit #1 with Tirion + `/config vortex`; real issues fixed in commit history; passing SonarQube Cloud gate on substantial TypeScript code with 85%+ coverage. |
| **Omega Usage** | 25 | Future AGI | 4 distinct agent roles with handoffs, crash-safe workflow checkpoints (Cookbook 39), supervised CLI worker sandbox (Cookbook 52), `SqliteMemoryStore` for failed hypotheses, genuine 6+ hour unattended log. |
| **Tool Synergy (Tie-Breaker)** | 20 | Sonar + Future AGI | Hits the **"Best"** tier: Omega delegates every code change to headless `tirion --prompt`, and nothing commits to the nightly branch until scoped mutation/fuzz verification AND SonarQube checks pass. |
| **Real-World Trust** | 20 | WeMakeDevs | Hard `src/` diff guardrail forbids silent production edits; binary ground truth (mutant `Survived` → `Killed`, or fuzz crash shrunk to regression test / quarantined); teams can safely enable this overnight. |
| **Demo Video** | 10 | WeMakeDevs | 2m 45s crisp recording: Tirion+Vortex build → live agent run → `kill -9` pull-the-plug recovery → *Vigil Morning Edition* editorial report & 6h log. |

## 2. Project Concept: `Vigil` (Mutation Testing + Property Fuzzing)

### The Problem

Code coverage metrics leave two major blind spots:

1. **Logic blind spots:** A repo can report 88% line coverage while missing boundary checks (`>=` vs `>`) or inverted conditions (`&&` vs `||`). **Mutation testing** exposes these.
2. **Input blind spots:** Unit tests only check inputs developers anticipate—missing `NaN`, empty strings, `"*/0"` cron expressions, negative numbers, or extreme ranges that trigger unhandled exceptions. **Property-based fuzzing** exposes these.

Teams rarely run either in CI because evaluating hundreds of mutants and fuzzing inputs takes hours.

### The Solution

**`Vigil`** is an autonomous overnight **test-hardening system** combining two complementary analysis engines into one unified, crash-safe pipeline:

* **Mutation Analysis (Core — StrykerJS):** Injects AST faults into `src/` to find surviving mutants where existing tests fail to catch broken logic.
* **Property Fuzzing (Phase 5.5 Plug-in — `fast-check`):** Tests exported pure functions in `src/` with thousands of adversarial inputs, shrinks any unhandled crash to a minimal 1-line reproducer, and queues it into the exact same pipeline.

While you sleep, `Vigil`:

1. Queries **SonarQube Cloud** (when configured) to prioritize high-complexity / hotspot source files.
2. Runs **StrykerJS** (and optionally **`fast-check`**) to discover surviving logic mutants and minimal crash reproducers, seeding one unified SQLite work queue (`kind: 'mutant' | 'fuzz_crash'`).
3. Uses an **Omega Triage Agent** to discard unobservable/equivalent mutants (log strings, dead branches) or duplicate crash signatures before spending coding tokens.
4. Spawns **headless Tirion (`tirion --prompt`)** inside an isolated **Git worktree** supervised by Omega's `CommandSubagentRunner` + `LocalSandbox` to author a minimal, targeted unit or regression test for one item at a time.
5. Enforces a **4-Gate Deterministic Verifier** (Diff Guard → Full Test Suite → Scoped Stryker Kill Proof / Fuzz Regression Check → SonarQube Quality Check) before cherry-picking the commit onto a morning review branch (`vigil/YYYY-MM-DD`).
6. Persists every transition atomically to disk/SQLite so a hard `SIGKILL` mid-edit cleans the orphaned worktree and resumes at the exact interrupted item with **zero repeated work**.
7. Publishes the ***Vigil Morning Edition*** — a self-contained **editorial broadsheet HTML report** (`runs/morning-edition.html`) alongside `runs/morning-report.md` (plus an optional Discord/Slack morning digest webhook) featuring verified test additions, honest failure logs, quarantined `src/` issues, the overnight crash & recovery log, and an interactive timeline scrubber.

### Core Safety Invariants (Never Violate)

1. **Never touch `main` directly:** All work lands on `vigil/<run-id>` (or `vigil/YYYY-MM-DD`) via isolated Git worktrees under `.vigil/worktrees/`.
2. **Hard `src/` Diff Guardrail:** By default, Tirion is strictly permitted to create/modify **test files only**. If `git diff --name-only` shows any change outside configured test globs, the patch is rejected and reverted. If Tirion diagnoses a genuine production bug in `src/` (whether from a surviving mutant or a `fast-check` crash), it outputs a structured `SUSPECTED_BUG` note and the Verifier quarantines it in the report's **Flagged for Human Review** section.
3. **Zero Repeated Completed Work:** Once a queue item reaches a terminal state (`killed`, `equivalent`, `escalated`, `bug_suspected`), no restart or crash recovery may ever re-invoke Tirion or re-triage it.
4. **Zero Secret Leakage to Subagents:** Headless Tirion workers execute under Omega's `LocalSandbox({ mode: "local", root, inheritEnv: false })`, receiving only `PATH`, `HOME`, `TMPDIR`, and the explicit LLM/Tirion config env vars—never `SONARQUBE_TOKEN`, `GITHUB_TOKEN`, or webhook URLs.
5. **Strict Attempt & Budget Caps:** Max 2 Tirion attempts per item. Failed attempts store their exact failure reason in **Omega `SqliteMemoryStore`** so Attempt #2 tries a different assertion strategy instead of looping identically.

## 3. Agent Operating Contract (Rules for Building This Repo)

Before writing code, the local agent MUST follow these rules:

1. **Verify Installed Omega Signatures First:** After installing `@future-agi/omega-core`, `@future-agi/omega-sdk`, and `@future-agi/omega-memory`, immediately inspect `node_modules/@future-agi/omega-*/dist/**/*.d.ts` (and reference `github.com/future-agi/omega` Cookbook Recipes `39`, `41`, `44`, `52`) to confirm exact import paths and constructor signatures. Do not guess API names.
2. **Use Node.js 22.18+ Native TypeScript / ESM:** Set `"type": "module"` in `package.json`, compile with `tsc` (`NodeNext` module resolution), and run tests with `vitest`.
3. **Zero Native C++ Addon Fragility for Judges:** Use Node 22's built-in `node:sqlite` (`DatabaseSync`) or pure-JS atomic JSONL + Omega's `SqliteMemoryStore` so judges running `npm install` on Windows, macOS, or Linux never hit `node-gyp` build failures. `fast-check` is pure JS with zero native dependencies.
4. **Filesystem Rule (WSL2 / Cross-Platform):** Keep the repo, target repo, `.omega/`, and `.vigil/` strictly on a native POSIX/ext4 filesystem (e.g., `~/projects/vigil`, never `/mnt/c` on WSL2) to prevent SQLite locking errors during `SIGKILL` crash tests.
5. **SonarQube-First Code Style (Every Commit Must Pass):**
   * Keep every function's **Cognitive Complexity less than 15** (extract small, focused helper functions).
   * **Never** use `child_process.exec` or `spawn(..., { shell: true })` with interpolated strings. Always use `execFile` / `spawn` with explicit argument arrays (prevents SonarQube command-injection security hotspots).
   * **Always HTML-escape** all code snippets, mutant diffs, fuzz inputs, file paths, and Tirion output (`&`, `<`, `>`, `"`, `'`) before interpolating into the HTML report template (prevents SonarQube XSS hotspots).
   * Zero unused variables, zero commented-out code blocks, zero `any` types (use `unknown` + `zod` validation), zero swallowed `catch {}` blocks (always log or rethrow structured errors).
   * Zero hardcoded tokens, API keys, or URLs with credentials.
   * Maintain **at least 85% unit test coverage** on `Vigil`'s own `src/` code so SonarQube Cloud's default "Sonar way" quality gate (80% coverage on new code) passes effortlessly.

## 4. Architecture & Multi-Agent Roster

### High-Level Execution Loop

```text
[Boot / Startup]
       │
       ▼
[Crash Reconciliation Pass] ──► Detect interrupted run / in_progress item
       │                         Prune orphaned git worktree, log crash_event
       │                         Re-queue ONLY interrupted item (0 repeated work)
       ▼
[Agent 1: Scanner (Omega)] ────► Query SonarQube Cloud hotspots (optional/free REST)
       │                         Run StrykerJS incremental baseline -> mutation.json
       │                         (Optional --fuzz) Run fast-check -> shrunk crash seeds
       │                         Seed unified durable queue (kind: mutant | fuzz_crash)
       ▼
  ┌────┴─────────────────────────────────────────────────────────┐
  │  FOR EACH queued item (within budget & wall-cap)             │
  │                                                              │
  │  [Checkpoint A: triaging]                                    │
  │  [Agent 2: Triage (Omega + runJson)]                         │
  │     ├─ Equivalent/Noise? -> mark `equivalent`, save rationale│
  │     └─ Actionable? -> read prior failure lessons from        │
  │                       Omega SqliteMemoryStore                │
  │                                                              │
  │  [Checkpoint B: patching]                                    │
  │  [Create isolated git worktree: .vigil/worktrees/<id>]       │
  │  [Agent 3: Test Author (Omega CommandSubagentRunner)]        │
  │     └─ Runs headless `tirion --prompt @task.md               │
  │         --format result-json                                 │
  │         --prompt-permission-mode fail-on-ask                 │
  │         --timeout 180` inside LocalSandbox(inheritEnv:false) │
  │                                                              │
  │  [Checkpoint C: verifying]                                   │
  │  [Agent 4: Verifier (Deterministic Checks + Omega)]          │
  │     1. Diff Guard: only test files modified?                 │
  │        (if SUSPECTED_BUG -> mark `bug_suspected`)            │
  │     2. Suite Green: `vitest run` exits 0?                    │
  │     3. Proof: scoped `stryker run` KILLED (for mutants) OR   │
  │        regression test captures shrunk payload (for fuzz)    │
  │     4. Quality Gate: tsc/lint + SonarQube check passes?      │
  │                                                              │
  │     ├─ ALL PASS -> commit in worktree -> cherry-pick to      │
  │     │              vigil branch -> mark `killed`             │
  │     └─ ANY FAIL -> write exact lesson to SqliteMemoryStore   │
  │                    retry if attempts < 2 else `escalated`    │
  │                                                              │
  │  [Finally: remove worktree + pace cooldown (15-20s)]         │
  └────┬─────────────────────────────────────────────────────────┘
       ▼
[Morning Report Publisher] ────► Write runs/morning-report.md
                                 Write runs/morning-edition.html (Broadsheet UI)
                                 Finalize runs/night-shift.log & .jsonl
                                 Optional: post Morning Digest to Discord/Slack
```

### The 4 Agent Roles (Omega Multi-Agent Rubric Alignment)

1. **Scanner (`src/agents/scanner.ts`):**
   * Runs `npx stryker run --dryRunOnly` on first boot to guarantee the target repo starts green.
   * Fetches SonarQube Cloud file complexity, open issues, and line coverage via SonarQube Cloud API (`src/integrations/sonarqube.ts`) if `SONARQUBE_PROJECT_KEY` is configured.
   * Executes incremental Stryker baseline (`npx stryker run --incremental`) and parses `reports/mutation/mutation.json`.
   * When `--fuzz` is enabled (Phase 5.5), also runs `src/workspace/fuzzer.ts` (`fast-check` property harness) against target modules, shrinks any unhandled exception/hang to a minimal reproducer, deduplicates by stack-trace signature, and seeds them into the same queue with `kind = 'fuzz_crash'`.
   * Ranks surviving items by `(isSonarHotspot * 50) + (fileIssueCount * 10) + severityWeight` (`fuzz_crash` gets high priority alongside `ConditionalExpression` / `EqualityOperator` / `LogicalOperator`).

2. **Triage (`src/agents/triage.ts`):**
   * Uses Omega's `runJson` with a strict Zod schema (`{ verdict: "actionable" | "equivalent" | "suspected_bug", confidence: number, rationale: string, testHint: string }`).
   * Remember Omega's documented caveat: `runAgent` returns raw text; always use `runJson` (which validates and runs a repair turn on malformed output).
   * For mutants: rejects logging-only or semantically identical mutations before Tirion ever spawns.
   * For `fuzz_crash` items: determines whether the shrunk input violates a valid input contract (needs a defensive regression test or `suspected_bug` quarantine) vs. an invalid/impossible test harness call.

3. **Test Author (`src/agents/author.ts`):**
   * Builds a crisp, self-contained Markdown prompt file (`<worktree>/.vigil-task.md`) containing: target file snippet, exact surviving mutant (`mutatorName`, original vs mutated code) OR shrunk `fast-check` crash payload + stack trace, existing test file, triage `testHint`, and any prior failed attempt lessons fetched from Omega `SqliteMemoryStore`.
   * Invokes headless Tirion via Omega's **`CommandSubagentRunner`** + **`createShellSubagentProfile`** + **`LocalSandbox({ mode: "local", root: worktreePath, inheritEnv: false })`** (Cookbook Recipe 52).
   * Exact CLI arguments:

     ```text
     tirion --prompt @.vigil-task.md --format result-json --prompt-permission-mode fail-on-ask --timeout 180
     ```

   * Parses JSON stdout for `final_text`, `outcome`, `session_id`, and `usage` (tokens, trimmed tokens, cost) and removes `.vigil-task.md` before diff inspection.

4. **Verifier (`src/agents/verifier.ts`):**
   * Executes the 4 deterministic checks (Section 8).
   * Records structured evidence in SQLite (`attempts` table), captures the exact test diff added (`git show <sha>`), and stores failure lessons in Omega `SqliteMemoryStore` scoped by `filePath + mutatorName` so subsequent attempts and future items in the same module learn from earlier mistakes.

## 5. Exact Repository Structure

Create this exact layout inside the `vigil` repository:

```text
vigil/
├── .env.example                    # All env vars documented (zero secrets)
├── .github/
│   └── workflows/
│       └── ci.yml                  # Vitest + coverage + SonarQube Cloud scan
├── LICENSE                         # MIT License
├── README.md                       # Complete setup, architecture, pull-the-plug guide
├── build.md                        # This blueprint
├── package.json                    # Node >=22.18.0, ESM, scripts
├── sonar-project.properties        # SonarQube Cloud config for Vigil itself
├── tsconfig.json                   # Strict TS, NodeNext
├── vitest.config.ts                # Coverage (v8) with lcov output for SonarQube
├── demo-target/                    # Self-contained realistic TS library (~1,200+ LOC)
│   ├── package.json                #   with Vitest + Stryker + fast-check config
│   ├── stryker.config.json         #   AND/OR point --target at any real TS repo
│   ├── src/                        #   pricing-engine, cron-matcher, rate-limiter,
│   └── tests/                      #   semver-range, retry-policy
├── runs/                           # Committed 6+ hour shift logs & Morning Edition
│   ├── .gitkeep
│   ├── night-shift.log             # Human-readable timestamped shift log
│   ├── night-shift.jsonl           # Machine-auditable structured event stream
│   ├── morning-report.md           # Markdown shift handover report
│   └── morning-edition.html        # "Vigil Morning Edition" Broadsheet UI (single-file)
├── src/
│   ├── cli.ts                      # Entrypoint: run | resume | status | report | open | demo-crash
│   ├── config/
│   │   ├── schema.ts               # Zod config & CLI option schemas (incl. --fuzz)
│   │   └── providers.ts            # $0 free-tier provider router & fallback config
│   ├── state/
│   │   ├── store.ts                # Durable SQLite state store (runs, items, attempts, crashes)
│   │   ├── memory.ts               # Omega SqliteMemoryStore wrapper for attempt lessons
│   │   └── reconcile.ts            # Boot-time SIGKILL crash recovery & worktree cleanup
│   ├── workspace/
│   │   ├── git.ts                  # Safe execFile git helpers (worktree, diff, cherry-pick)
│   │   ├── stryker.ts              # Stryker baseline runner, mutation.json parser, scoped killer
│   │   └── fuzzer.ts               # (Phase 5.5) fast-check property fuzzer & crash shrinker
│   ├── integrations/
│   │   ├── sonarqube.ts            # SonarQube Cloud REST client (hotspots, issues, quality gate)
│   │   ├── tirion.ts               # Omega CommandSubagentRunner wrapper for headless Tirion
│   │   └── webhook.ts              # Optional zero-dep Discord/Slack Morning Digest webhook
│   ├── agents/
│   │   ├── workflow.ts             # Omega defineWorkflow + crash-safe checkpoint saver (Recipe 39)
│   │   ├── scanner.ts              # Agent 1: Sonar hotspot + Stryker (+ optional fuzz) seeder
│   │   ├── triage.ts               # Agent 2: Omega runJson equivalence & crash filter
│   │   ├── author.ts               # Agent 3: Worktree + headless Tirion test author
│   │   └── verifier.ts             # Agent 4: 4-Gate deterministic verifier & committer
│   ├── pacing/
│   │   └── rate-limiter.ts         # Free-tier pacing, 429 exponential backoff, budget caps
│   ├── logging/
│   │   └── logger.ts               # Dual writer: runs/night-shift.log + runs/night-shift.jsonl
│   └── report/
│       ├── generator.ts            # Compiles shift metrics, kills, fuzz crashes, crash autopsy
│       ├── markdown.ts             # Renders runs/morning-report.md
│       └── edition/                # Modular Broadsheet HTML renderer (complexity < 15 each)
│           ├── escape.ts           # Strict HTML/JSON escaping helpers (XSS-safe)
│           ├── styles.ts           # Editorial Light + Dark Mode CSS (inline)
│           ├── masthead.ts         # Masthead, Quality Gate Box, Lead Summary & Coverage Gap SVG
│           ├── timeline.ts         # Interactive 00:00-06:30 timeline scrubber + inline JS
│           ├── incidents.ts        # Overnight Incident & Crash Recovery Log (SIGKILL autopsy)
│           ├── fixes.ts            # Mutation & Fuzzing Verified Fixes with expandable diffs
│           ├── escalations.ts      # Honest Skipped, Escalated & Flagged Source Issues sections
│           └── render.ts           # Assembles single-file runs/morning-edition.html
└── tests/
    ├── fixtures/
    │   ├── mock-tirion-cli.mjs     # Deterministic stand-in CLI for keyless CI & crash tests
    │   └── sample-mutation.json    # Realistic Stryker mutation.json fixture
    ├── state-store.test.ts         # Durable state transitions & idempotency tests
    ├── stryker-parser.test.ts      # Mutant parsing, ranking, and scoped kill checks
    ├── fuzzer.test.ts              # (Phase 5.5) fast-check crash capture & shrinking tests
    ├── git-worktree.test.ts        # Worktree creation, diff guard, orphan pruning
    ├── rate-limiter.test.ts        # Backoff, cooldown, and hard budget cap tests
    ├── tirion-runner.test.ts       # Omega CommandSubagentRunner + secret-isolation test
    ├── crash-recovery.test.ts      # Real child-process SIGKILL -> resume -> 0 duplicates test
    └── morning-edition.test.ts     # Broadsheet HTML, XSS escaping, honesty & timeline tests
```

## 6. Durable State Schema & Crash-Recovery Protocol (Pull-the-Plug Engine)

### Why This Matters Most

Omega's Cookbook Recipe 39 explicitly documents that **when a Node process receives `SIGKILL`, the step currently executing dies and JavaScript does not resume mid-function**—recovery happens on restart by loading durable checkpoints and reconciling in-flight side effects.

### SQLite Tables (`src/state/store.ts` → stored at `<stateDir>/vigil.sqlite`, WAL mode enabled)

```sql
CREATE TABLE IF NOT EXISTS shift_runs (
  run_id TEXT PRIMARY KEY,
  target_repo TEXT NOT NULL,
  base_branch TEXT NOT NULL,
  shift_branch TEXT NOT NULL,
  status TEXT NOT NULL, -- 'running' | 'completed' | 'interrupted' | 'budget_stopped'
  started_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  finished_at TEXT,
  baseline_score REAL,
  final_score REAL,
  baseline_line_coverage REAL,
  final_line_coverage REAL,
  baseline_killed INTEGER DEFAULT 0,
  baseline_survived INTEGER DEFAULT 0,
  total_mutants INTEGER DEFAULT 0,
  fuzz_crashes_found INTEGER DEFAULT 0,
  config_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS work_items (
  run_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'mutant', -- 'mutant' | 'fuzz_crash'
  file_path TEXT NOT NULL,
  mutator_name TEXT NOT NULL,          -- for fuzz_crash: target exported function name
  start_line INTEGER NOT NULL,
  end_line INTEGER NOT NULL,
  original_code TEXT NOT NULL,         -- for fuzz_crash: shrunk input JSON payload
  replacement_code TEXT NOT NULL,      -- for fuzz_crash: error message / stack summary
  priority_score REAL NOT NULL DEFAULT 0,
  sonar_hotspot INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  -- Allowed statuses:
  -- 'queued' | 'triaging' | 'patching' | 'verifying'
  -- Terminal: 'killed' | 'equivalent' | 'escalated' | 'bug_suspected'
  attempts INTEGER NOT NULL DEFAULT 0,
  worktree_path TEXT,
  triage_rationale TEXT,
  final_commit_sha TEXT,
  test_diff_snippet TEXT,
  escalation_reason TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (run_id, item_id)
);

CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  attempt_number INTEGER NOT NULL,
  provider TEXT,
  model TEXT,
  tirion_session_id TEXT,
  tirion_outcome TEXT,
  tokens_in INTEGER DEFAULT 0,
  tokens_out INTEGER DEFAULT 0,
  tokens_trimmed INTEGER DEFAULT 0,
  diff_guard_passed INTEGER DEFAULT 0,
  suite_passed INTEGER DEFAULT 0,
  stryker_killed INTEGER DEFAULT 0,
  sonar_passed INTEGER DEFAULT 0,
  failure_reason TEXT,
  duration_ms INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS crash_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL,
  detected_at TEXT NOT NULL,
  interrupted_item_id TEXT,
  interrupted_stage TEXT,
  orphaned_worktree_cleaned TEXT,
  completed_before_crash INTEGER NOT NULL,
  recovery_duration_ms INTEGER NOT NULL
);
```

### Boot-Time Crash Reconciliation Algorithm (`src/state/reconcile.ts`)

Every time `vigil run` or `vigil resume` boots:

1. Check `shift_runs` for an existing run with `status = 'running'` matching the target repo (or explicit `--run-id`).
2. If found, **we are recovering from a crash / pull-the-plug event**:
   * Record `t0 = Date.now()`.
   * Count `completedCount` = items in terminal states (`killed`, `equivalent`, `escalated`, `bug_suspected`).
   * Query all items in non-terminal active states (`triaging`, `patching`, `verifying`).
   * For each active item:
     * If `worktree_path` exists on disk, forcibly remove it via `git worktree remove --force <path>` followed by `git worktree prune`.
     * Reset its status back to `'queued'` **without** incrementing `attempts` (or increment only if a full Tirion run already logged an attempt row).
   * Insert a row into `crash_events` with exact timestamps, `completed_before_crash`, cleaned worktree path, and `recovery_duration_ms`.
   * Log crisp recovery lines to `runs/night-shift.log`:

     ```text
     03:12:44 [system]    interrupted run detected (run_id=vigil-20261221-01, interrupted at item #14 stage=patching)
     03:12:45 [recovery]  pruned orphaned worktree .vigil/worktrees/m-14; skipping 13 completed items (0 repeated work)
     03:12:45 [recovery]  resuming cleanly from item #14 of 42
     ```

3. Also wire **Omega's `defineWorkflow` + `onEvent` (`workflow.checkpointed`)** per item workflow (Recipe 39) writing atomic `checkpoint.json.tmp` → `fs.renameSync` → `checkpoint.json` inside `.vigil/checkpoints/<run-id>/<item-id>.json`, so each item's internal 4-step workflow (`triage → patch → verify → commit`) also uses native Omega superstep checkpointing.

## 7. Verified Tool Integration Details

### A. Omega Packages & Cookbook Patterns

Install exact hackathon-mandated packages (Node.js 22.18+):

```bash
npm install @future-agi/omega-core @future-agi/omega-sdk @future-agi/omega-memory zod
npm install -D typescript tsx vitest @vitest/coverage-v8 @types/node fast-check
```

* **Never** install `@omega/*`.
* Use **Cookbook 52 (`CommandSubagentRunner` + `LocalSandbox`)** to run Tirion:
  * Set `inheritEnv: false` on `LocalSandbox` so parent secrets (`SONARQUBE_TOKEN`, `GITHUB_TOKEN`, `DISCORD_WEBHOOK_URL`) cannot leak to the worker.
  * Explicitly pass only the required LLM env var (e.g., `GEMINI_API_KEY` or `OPENROUTER_API_KEY`) and `TIRION_SETTINGS_PATH` (if set) in `profile.env`.
  * Set `timeoutMs: 180_000` (3 minutes per item edit) so a stuck edit is automatically cancelled and cleaned up.
* Use **Omega `SqliteMemoryStore.open(".vigil/omega-memory.sqlite", { lexical: true })`** to store failure lessons:
  * Scope: `workspace`, `workspaceId: runId`, `kind: "episodic"`.
  * Before calling Tirion on Attempt #2 (or on another item in the same file), query `memoryStore.search({ text: `${item.filePath} ${item.mutatorName}`, limit: 3 })` and inject those lessons under `## Previous Failed Attempts (Do Not Repeat)` in the prompt file.
* Use **Omega `runJson`** for the Triage Agent so structured JSON output is strictly validated and auto-repaired if a free-tier model returns messy formatting.

### B. Headless Tirion Invocation (`src/integrations/tirion.ts`)

Verify `tirion --version` and `tirion doctor --json` at startup (with `--mock-tirion` flag supported for keyless unit tests).

* Command executed by `CommandSubagentRunner`:

  ```ts
  const args = [
    "--prompt", `@${taskPromptRelativePath}`,
    "--format", "result-json",
    "--prompt-permission-mode", "fail-on-ask",
    "--timeout", String(config.tirionTimeoutSec),
  ];
  ```

* **Important path rule from Tirion docs:** Always pass paths **relative to the worktree root** (never `/tmp/...` symlinks) so Tirion never considers the file outside the workspace and fails with `permission_fail`.
* Parse JSON result with Zod (`final_text`, `outcome`, `session_id`, `usage.input_tokens`, `usage.output_tokens`, `usage.trimmed_tokens`, `usage.cost_usd`).
* **Tirion Prompt Template (`.vigil-task.md`)** — keep it tight, structured, and unambiguous:
  * For `kind === 'mutant'`: target file path, line numbers, mutation operator, original vs mutated code, and existing test file.
  * For `kind === 'fuzz_crash'`: target file path, exported function name, shrunk `fast-check` crashing input JSON, and stack trace.
  * **Strict rules:**
    1. Modify or create **test files only** (never edit files under `src/`).
    2. For mutants: write the smallest, cleanest Vitest unit test that **passes on the original code** and **fails when the mutation is applied**.
    3. For fuzz crashes: if the crash is an expected error that lacks test coverage, write a regression test asserting the contract; if the crash proves a genuine unhandled bug in `src/`, do **not** edit `src/`—instead output a JSON block starting with `SUSPECTED_BUG:` explaining the root cause and suggested fix.
    4. Follow SonarQube clean-code practices (descriptive test names, no duplicated setup, no flaky timers/randomness).
    5. Run `npx vitest run <testFile>` to confirm your new test passes before finishing.

### C. StrykerJS Runner & Scoped Kill Proof (`src/workspace/stryker.ts`)

* **Baseline Run (Scanner):**

  ```bash
  npx stryker run --incremental --reporters json,clear-text
  ```

  Reads `<targetRepo>/reports/mutation/mutation.json`. Filter strictly for `status === "Survived"` or `status === "NoCoverage"` (prioritize `"Survived"` first).

* **Scoped Kill Verification (Verifier — fast, seconds per mutant):**

  ```bash
  npx stryker run --mutate "<relativeFilePath>:<startLine>-<endLine>" --reporters json
  ```

  Parse the resulting `mutation.json` inside the isolated worktree, match the mutant by `(filePath, mutatorName, startLine, replacement)`, and verify its status is now `"Killed"`.

### D. `fast-check` Property Fuzzer (`src/workspace/fuzzer.ts` — Phase 5.5)

* Pure-JS, zero-Docker property-based fuzzer invoked by Scanner when `--fuzz` is enabled.
* Runs `fc.check(fc.property(...), { numRuns: 500, timeout: 2000 })` against configured pure exported functions in the target repo (e.g., `demo-target`'s `parseCron`, `calculatePrice`, `parseSemver`, `evaluateRetry`).
* Captures any unhandled exception or timeout (>2s hang), records `fast-check`'s automatically shrunk `counterexample`, deduplicates by `(filePath, fnName, errorName)`, and returns `FuzzCrashRecord[]` to seed into the unified `work_items` table with `kind = 'fuzz_crash'`.

### E. SonarQube Cloud Integration (`src/integrations/sonarqube.ts`)

Use SonarQube Cloud's free public REST API directly via native Node `fetch` (zero Docker dependency for judges):

* **Hotspot Prioritization (Scanner):**
  * `GET https://sonarcloud.io/api/issues/search?componentKeys=<projectKey>&resolved=false&ps=100`
  * `GET https://sonarcloud.io/api/measures/component_tree?component=<projectKey>&metricKeys=cognitive_complexity,coverage,ncloc&qualifiers=FIL&ps=100`
  * Gracefully degrades to complexity/AST-based priority if `SONARQUBE_PROJECT_KEY` is unset.
* **Quality Gate Check (Verifier & Final Summary):**
  * `GET https://sonarcloud.io/api/qualitygates/project_status?projectKey=<projectKey>`
  * Checks `projectStatus.status === "OK"`.

## 8. The 4-Gate Deterministic Verifier (`src/agents/verifier.ts`)

Every Tirion edit in a worktree MUST pass all 4 gates in order before merging to `vigil/<run-id>`:

1. **Gate 1 — Diff Guard:**
   * Run `git status --porcelain` and `git diff --name-only HEAD` inside the worktree.
   * Reject if zero files changed (unless Tirion emitted `SUSPECTED_BUG:` → transition item to `bug_suspected`).
   * Reject if **any** modified/added file is outside configured test patterns (`**/*.test.ts`, `**/*.spec.ts`, `tests/**`, `__tests__/**`). Record failure reason: `"Diff guard violation: modified non-test file <file>"`.
2. **Gate 2 — Test Suite Green:**
   * Run `npx vitest run` inside the worktree (timeout 120s). Must exit `0`. Capture failing assertion tail if non-zero and save to `SqliteMemoryStore`.
3. **Gate 3 — Deterministic Proof:**
   * If `kind === 'mutant'`: run scoped Stryker on `file:startLine-endLine` inside the worktree and assert target mutant status is `"Killed"`.
   * If `kind === 'fuzz_crash'`: verify that the new test file references the shrunk counterexample and passes `vitest run` cleanly (or was properly quarantined as `bug_suspected` in Gate 1).
4. **Gate 4 — Static / SonarQube Quality Check:**
   * Run `npx tsc --noEmit` in worktree (zero type errors).
   * Check that Tirion's Vortex/SonarQube check reported no unresolved blocker/critical issues.
   * If all 4 gates pass: commit inside the worktree (`test(vigil): cover <mutatorName> in <file>:<line>`), capture the compact unified diff (`test_diff_snippet`) for the Morning Edition, cherry-pick onto `vigil/<run-id>`, store `final_commit_sha`, and mark item `killed`.

## 9. Zero-Cost ($0) Free-Tier LLM Router, Pacing & Budget Guard

To run **6+ hours unattended for $0** without hitting `429 Too Many Requests` stalls:

1. **Multi-Provider Free Pool (`src/config/providers.ts`):**
   * **Primary:** Google AI Studio (`GEMINI_API_KEY`) — non-thinking free Gemini Flash model (avoid thinking models on direct `google:` multi-agent handoff routes where thought-signature replay can error).
   * **Fallback #1:** OpenRouter (`OPENROUTER_API_KEY`) — `:free` tool-calling models (e.g., `openrouter:openrouter/free` or configured `OMEGA_FALLBACK_MODEL`).
   * **Fallback #2 (Triage only):** Optional Groq (`GROQ_API_KEY`) strictly for short less-than-2K-token equivalence triage calls (never for Tirion).
   * **Offline/Local Option:** Ollama (`OLLAMA_BASE_URL`) if configured.
2. **Rate Limiter & Backoff (`src/pacing/rate-limiter.ts`):**
   * Enforce a configurable inter-item cooldown (`--cooldown-sec 20`, default 20s) so free RPM limits (5–15 RPM) are never saturated.
   * On HTTP `429` or provider quota error: exponential backoff (`30s → 60s → 120s`) → automatic failover to next configured provider + log `[provider] switched google -> openrouter (reason: 429 quota)`.
   * **Hard Caps:** `--max-hours 6.5` (default), `--max-items`, `--max-llm-calls` (default 250), `--max-cost-usd` (default `0`).
3. **Genuine 6-Hour Work Pacing (Zero Fake Sleeps):**
   * Ensure the target repository has enough real modules (1,500–2,500 LOC, ~250–500 total mutants, ~40–80 surviving mutants + optional fuzz corpus) so real Stryker baseline runs + per-item triage + Tirion worktree edits + full Vitest runs + scoped Stryker kill verifications naturally span 6+ hours.

## 10. Target Repository Strategy (`demo-target/` + Real Repo Mode)

Support **two modes** via `--target <path>`:

1. **Built-in `demo-target/` (Included in this repo for instant judge testing):**
   * A clean, realistic ~1,200–1,800 LOC TypeScript business-logic library (zero network deps, fast Vitest runner) covering 5 real-world modules with subtle boundary/logic edge cases:
     * `src/pricing-engine.ts` (tiered discounts, tax rounding, coupon stacking, minimum-order boundaries)
     * `src/cron-matcher.ts` (cron field parser, ranges, step values, next-run calculator)
     * `src/rate-limiter.ts` (token-bucket & sliding-window quota math)
     * `src/semver-range.ts` (version parsing, `^`/`~` range matching, prerelease ordering)
     * `src/retry-policy.ts` (exponential backoff, jitter bounds, circuit-breaker state transitions)
   * Initial test suite (`tests/*.test.ts`) achieves **~85% line coverage** while leaving **~45–70 real surviving boundary/operator mutants** (plus 2–3 realistic edge-case input crashes for the optional Phase 5.5 `fast-check` fuzzer).
2. **External Real Repo Mode:**
   * `vigil run --target /path/to/any-ts-repo` works on any TypeScript+Vitest repo.

## 11. *Vigil Morning Edition* — Newspaper-Style UI, Logs & Digest Webhook

### A. Auditable Logs (`runs/night-shift.log` + `runs/night-shift.jsonl`)

Every event writes simultaneously to:

* `runs/night-shift.log` (clean, fixed-width human-readable log)
* `runs/night-shift.jsonl` (one JSON object per line: `ts`, `runId`, `agent`, `event`, `itemId`, `durationMs`, `tokens`, `commitSha`, `details`)

### B. *Vigil Morning Edition* Broadsheet UI (`runs/morning-edition.html`)

Generated deterministically (0 extra LLM tokens) at the end of every shift as a **single, self-contained HTML file** (inline CSS + vanilla JS, zero external CDNs/fonts), opened via `vigil open`. Uses a crisp **Editorial Light** broadsheet layout by default with a 1-click **Dark Mode** toggle in the top right.

Every broadsheet section maps directly to real SQLite + JSONL data:

1. **The Masthead (`src/report/edition/masthead.ts`):**
   * Title: **`VIGIL · MORNING EDITION`**
   * Sub-bar: `ISSUE #01 · PUBLISHED 06:32 AM · 6h 19m UNATTENDED · COST: $0.00 (FREE TIER)`
   * Right-corner **Quality Gate Status**: `SONARQUBE QUALITY GATE: PASSED` (or `FAILED` — always honest).
2. **Lead Summary & Coverage Gap Chart (`masthead.ts`):**
   * Deterministically generated headline from the highest-impact file: e.g., `19 SURVIVING MUTANTS RESOLVED OVERNIGHT; PRICING ENGINE HARDENED BY +22.5%`.
   * **Inline SVG Coverage Gap Chart:** Two-bar comparison directly under the headline:
     * *Line Coverage (CI baseline):* `86.4% → 88.1% (+1.7%)`
     * *Mutation Score (Effective fault detection):* `61.2% → 84.7% (+23.5%)`
   * 1-click copyable `git merge --no-ff vigil/YYYY-MM-DD` command bar.
3. **Interactive Overnight Timeline Scrubber (`src/report/edition/timeline.ts`):**
   * Embeds `runs/night-shift.jsonl` safely inside `<script id="shift-data" type="application/json">` (with `</script>` escaped).
   * Draws a horizontal **00:00 → 06:30** timeline bar across the top of the page:
     * Green ticks = verified mutant kills / fuzz regressions added
     * Gray ticks = equivalent mutants skipped
     * Amber ticks = retries or free-tier `429` provider failovers
     * Red marker = `SIGKILL` crash & recovery event
   * Clicking any tick scrolls smoothly to and highlights that item's diff or incident entry.
4. **Overnight Incident & Recovery Log (`src/report/edition/incidents.ts`):**
   * Clean monospace dispatch log showing exact `SIGKILL` detection time, interrupted item ID & stage, orphaned worktree pruned, recovery duration in ms, and mathematical proof: **`0 completed items repeated / 0 duplicate tokens spent`**.
5. **Verified Test Additions — Mutation & Fuzzing (`src/report/edition/fixes.ts`):**
   * **Mutation Analysis:** Compact table of every killed mutant (`ID`, `File:Line`, `Operator Change`, `Commit SHA`).
   * **Property Fuzzing (when `--fuzz` active):** Compact table of every `fast-check` crash shrunk to a minimal input and locked down with a regression test.
   * Clicking any row expands the **exact Vitest test diff Tirion wrote** (HTML-escaped) plus a 1-click **Copy `git cherry-pick <sha>`** button.
6. **Skipped, Escalated & Flagged Issues (`src/report/edition/escalations.ts`):**
   * **Escalated After 2 Attempts:** Exact failure reasons from Attempt #1 and Attempt #2 (never hide failures).
   * **Skipped as Equivalent:** Noise mutants filtered by Omega Triage + estimated tokens saved.
   * **Rate-Limit & Failover Log:** Honest count of `429` backoffs and `Google → OpenRouter` failovers.
   * **Flagged for Human Review (Quarantined `src/` Issues):** Highlighted editorial box for any `bug_suspected` items (from either Mutation Analysis or Property Fuzzing) where Tirion identified broken `src/` logic and the Diff Guard refused to modify production code.
7. **Run Metrics & Telemetry Strip (Bottom Bar):**
   * Boxed monospace receipts: `MUTANTS SCANNED`, `FUZZ INPUTS TESTED`, `TIRION INVOCATIONS`, `TOKENS SAVED BY TIRION TRIMMING`, `DIFF GUARD VIOLATIONS BLOCKED`, and `TOTAL RUNTIME`.

### C. Markdown Handover Report (`runs/morning-report.md`)

Companion terminal-friendly Markdown report containing the exact same 5 honest sections for GitHub PR descriptions and CLI viewing.

### D. Optional Morning Digest Webhook (`src/integrations/webhook.ts`)

* If `DISCORD_WEBHOOK_URL` or `SLACK_WEBHOOK_URL` is set in `.env`, sends a single native `fetch` POST at shift end with a crisp 5-line morning summary (headline, Mutation Score delta, crash recovery receipt, and path to `runs/morning-edition.html`).
* If unset, silently skips with zero error (zero setup burden for judges).

## 12. SonarQube Cloud Quality Gate Setup (`sonar-project.properties` & CI)

Create `sonar-project.properties` at the repo root (replacing placeholders with your SonarQube Cloud org & project key during Phase 0):

```properties
sonar.organization=YOUR_SONAR_ORG
sonar.projectKey=YOUR_SONAR_PROJECT_KEY
sonar.projectName=Vigil
sonar.sources=src
sonar.tests=tests
sonar.typescript.lcov.reportPaths=coverage/lcov.info
sonar.exclusions=demo-target/**,runs/**,dist/**,coverage/**,.vigil/**
sonar.test.inclusions=tests/**/*.test.ts
```

Create `.github/workflows/ci.yml` to run on every push to `main` and PR:

1. Checkout with `fetch-depth: 0` (required by SonarQube for blame/new-code detection).
2. Setup Node `22.18+`.
3. `npm ci` → `npm run typecheck` → `npm run test:coverage`.
4. Run `SonarSource/sonarqube-scan-action@v5` with `SONAR_TOKEN` secret.

## 13. Phased Build Plan (Execute Strictly In Order)

### Phase 0 — Environment, Repo & Tool Verification

1. Verify Node.js `22.18+`, Git, Tirion (`tirion --version`), and Omega (`omega --version`).
2. Initialize public GitHub repo (`vigil`) with MIT `LICENSE`, `.gitignore` (ignore `node_modules/`, `dist/`, `.env`, `.vigil/`, `.omega/`, `coverage/`, `reports/` — **do NOT ignore `runs/`**).
3. Import the public repo into **SonarQube Cloud** (free) and connect Tirion via `/config vortex`.
4. Scaffold `package.json`, `tsconfig.json`, `vitest.config.ts`, `.env.example`, `sonar-project.properties`, and `.github/workflows/ci.yml`.
5. Install `@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`, `zod`, and dev deps (`fast-check` included). Inspect `node_modules/@future-agi/omega-core` `.d.ts` files to lock in exact API imports before Phase 1.
6. **Exit Check:** `npm run typecheck` and `npm test` pass; commit #1 pushed; SonarQube Cloud shows initial analysis.

### Phase 1 — Config, Logger, Rate Limiter & Durable SQLite State Store

1. Implement `src/config/schema.ts` and `src/config/providers.ts` (Zod-validated CLI + env config including `--fuzz`, multi-provider free-tier fallback list, optional webhook URLs).
2. Implement `src/logging/logger.ts` writing aligned `runs/night-shift.log` + structured `runs/night-shift.jsonl`.
3. Implement `src/pacing/rate-limiter.ts` (inter-item cooldown, `429` exponential backoff, provider failover, wall-clock & LLM call caps).
4. Implement `src/state/store.ts` (WAL-mode SQLite schema from Section 6 with `kind: 'mutant' | 'fuzz_crash'`, transactional status updates, idempotent seeding, shift stats queries).
5. Implement `src/state/memory.ts` wrapping Omega's `SqliteMemoryStore` for storing and querying failure lessons.
6. Write unit tests: `tests/state-store.test.ts` and `tests/rate-limiter.test.ts`.
7. **Exit Check:** All unit tests green, coverage over 85%, SonarQube checks clean, commit.

### Phase 2 — `demo-target/`, Git Worktree Manager & StrykerJS Runner

1. Build `demo-target/` with 5 realistic TypeScript modules (~1,200–1,500 LOC total), Vitest config, `stryker.config.json`, and initial ~85%-coverage test suite containing ~45–70 real surviving mutants.
2. Verify `cd demo-target && npm install && npx vitest run && npx stryker run --dryRunOnly` passes.
3. Implement `src/workspace/git.ts` using safe `execFile("git", [...])` helpers (`ensureShiftBranch`, `createWorktree`, `removeWorktree`, `pruneWorktrees`, `getChangedFiles`, `commitAndCherryPick`, `getCommitDiff`).
4. Implement `src/workspace/stryker.ts` (`runDryRun`, `runBaseline`, `verifyMutantKilled`).
5. Write unit tests: `tests/stryker-parser.test.ts` and `tests/git-worktree.test.ts`.
6. **Exit Check:** All tests green, SonarQube clean, commit.

### Phase 3 — SonarQube Integration, Omega Scanner & Triage Agents

1. Implement `src/integrations/sonarqube.ts` (SonarQube Cloud REST client for issues, complexity measures, and quality gate status; graceful fallback when offline or unconfigured).
2. Implement `src/agents/scanner.ts` (combines Stryker baseline + SonarQube hotspot ranking → seeds `work_items` table idempotently).
3. Implement `src/agents/triage.ts` using Omega's `runJson` with strict Zod output schema (`actionable | equivalent | suspected_bug`, `confidence`, `rationale`, `testHint`) and provider fallback routing.
4. Implement `src/state/reconcile.ts` (boot-time `SIGKILL` detection, orphan worktree cleanup, re-queue interrupted item only, record `crash_events` row).
5. Write tests covering Sonar parsing, priority sorting, and triage structured output.
6. **Exit Check:** Tests green, SonarQube clean, commit.

### Phase 4 — Supervised Headless Tirion Worker (Cookbook 52) & 4-Gate Verifier

1. Implement `src/integrations/tirion.ts` using Omega's `CommandSubagentRunner`, `createShellSubagentProfile`, and `LocalSandbox({ mode: "local", root: worktreePath, inheritEnv: false })` with injectable `--tirion-bin` for deterministic CI & crash testing.
2. Implement `src/agents/author.ts` (fetches prior lessons from `SqliteMemoryStore`, prepares worktree, invokes `tirion.ts`).
3. Implement `src/agents/verifier.ts` enforcing all 4 gates (Diff Guard → `vitest run` → scoped Stryker kill proof / fuzz check → `tsc`/Sonar check), capturing `test_diff_snippet`, committing + cherry-picking on pass, and writing exact failure lessons to `SqliteMemoryStore` on fail.
4. Implement `src/agents/workflow.ts` tying Scanner → Triage → Test Author → Verifier together using Omega `defineWorkflow` + `AgentWorkflowRunner` + atomic `workflow.checkpointed` saver (Cookbook 39).
5. Write `tests/tirion-runner.test.ts` verifying secret isolation (`SONARQUBE_TOKEN` invisible inside sandbox), timeout cancellation, and error handling.
6. **Exit Check:** Live end-to-end test killing 1–2 real surviving mutants in `demo-target/` using real headless Tirion succeeds. Commit.

### Phase 5 — Pull-the-Plug Test, *Vigil Morning Edition* Broadsheet UI & Digest Webhook

1. Implement `src/report/generator.ts`, `src/report/markdown.ts`, and the modular broadsheet renderer under `src/report/edition/` (`escape.ts`, `styles.ts`, `masthead.ts`, `timeline.ts`, `incidents.ts`, `fixes.ts`, `escalations.ts`, `render.ts`).
2. Implement `src/integrations/webhook.ts` (optional Discord/Slack morning digest via native `fetch`).
3. Implement `src/cli.ts` with clean subcommands:
   * `vigil run --target <path> [--fuzz] [--max-hours 6.5] [--max-items N] [--cooldown-sec 20] [--sonar-project <key>]`
   * `vigil resume --target <path> [--run-id <id>]`
   * `vigil status --target <path>`
   * `vigil report --target <path>`
   * `vigil open [--file runs/morning-edition.html]` (opens *Vigil Morning Edition* in the default browser)
   * `vigil demo-crash --target ./demo-target` (automated pull-the-plug demo helper)
4. Write **`tests/crash-recovery.test.ts`** (real child-process `SIGKILL` mid-item #2 → `resume` → asserts orphan worktree pruned, `completed_before_crash === 1`, 0 repeated work on item #1, item #2 completes).
5. Write **`tests/morning-edition.test.ts`** verifying all broadsheet sections, Coverage Gap SVG, timeline JSON embedding, XSS HTML escaping, and Flagged for Human Review rendering.
6. **Exit Check:** Full test suite passes with 85%+ coverage; SonarQube Cloud quality gate on `main` is **GREEN**. Commit.

### Phase 5.5 — Optional `fast-check` Property Fuzzer Plug-in

*(Execute only after Phases 0–5 are 100% green and passing SonarQube Cloud.)*

1. Implement `src/workspace/fuzzer.ts` (~120 lines) using `fast-check` to fuzz pure exported functions in the target repo, shrink unhandled exceptions/hangs to minimal counterexamples, and deduplicate by stack signature.
2. Wire `fuzzer.ts` into `src/agents/scanner.ts` behind the `--fuzz` flag so discovered crashes seed directly into the existing `work_items` SQLite table with `kind = 'fuzz_crash'`.
3. Confirm `src/agents/author.ts`, `src/agents/verifier.ts`, and `src/report/edition/fixes.ts` handle `kind === 'fuzz_crash'` cleanly.
4. Write `tests/fuzzer.test.ts` verifying crash detection, counterexample shrinking, and deduplication.
5. **Exit Check:** `npm run test:coverage` stays above 85%; SonarQube Cloud remains **GREEN**. Commit.

### Phase 6 — The Real 6+ Hour Unattended Overnight Shift (Target: Mon Dec 21 Night)

1. Start the unattended shift with `--fuzz --max-hours 6.5 --cooldown-sec 20` (or without `--fuzz` if Phase 5.5 was skipped) before going to sleep (leave **zero** manual intervention for at least 6 hours straight).
2. In the morning:
   * Verify `runs/night-shift.log` spans **at least 6 hours** of real timestamps.
   * Run `vigil open` to inspect ***Vigil Morning Edition*** (`runs/morning-edition.html`) and verify `runs/morning-report.md`.
   * Commit `runs/` to the repo and confirm SonarQube Cloud quality gate remains **PASSED** on `main`.

### Phase 7 — Polish, Demo Video & Submission (Tue–Wed Dec 22–23)

1. Polish `README.md` with 30-second quickstart, exact judge pull-the-plug commands, architecture flowchart, transparent AI tool disclosure, SonarQube Cloud link/badge, and a screenshot of *Vigil Morning Edition*.
2. Record a tight **2m 45s demo video** (strictly 3 minutes or less):
   * `0:00–0:20` — The problem (85% coverage, 68 surviving mutants + edge-case input crashes) + `Vigil` overview.
   * `0:20–0:55` — **Tirion + SonarQube Cloud:** show Tirion building/fixing a real issue with `/config vortex` and the passing SonarQube Cloud quality gate on `main`.
   * `0:55–1:30` — **Agents at Work:** Scanner → Triage → Omega `CommandSubagentRunner` spawning headless `tirion --prompt` in a worktree → 4-Gate Verifier killing a real mutant.
   * `1:30–2:15` — **Live Pull-the-Plug Test:** Kill the running process mid-item (`kill -9` / `Ctrl+C`), restart `vigil resume`, show orphaned worktree pruned, completed items skipped (`0 repeated work`), and interrupted item resumed & completed.
   * `2:15–2:45` — **6-Hour Log & *Vigil Morning Edition*:** Scroll `runs/night-shift.log` timestamps + open `runs/morning-edition.html` (showing the Coverage Gap chart, interactive timeline scrubber, Mutation & Fuzzing diffs, Overnight Incident Log, and honest Skipped/Escalated section).
3. Complete all submission & bonus items before **Wed, Dec 23, 2026 at 11:59 PM IST**:
   * [ ] Star `https://github.com/future-agi/omega` on GitHub (Apple HomeView draw).
   * [ ] Publish X post tagging `@SonarSource`, `@FutureAGI_`, `@WeMakeDevs` with demo clip + *Vigil Morning Edition* front-page screenshot.
   * [ ] Publish LinkedIn post tagging `Sonar`, `Future AGI`, `WeMakeDevs` with demo clip + *Vigil Morning Edition* front-page screenshot.
   * [ ] Submit GitHub repo URL, SonarQube Cloud link, demo video link, X & LinkedIn links, and Tirion/Omega feedback form on the WeMakeDevs Night Shift submission page.

## 14. Immediate Kickoff Command for Tirion

Once you have placed this `build.md` in your new empty repo folder and connected `/config vortex`, paste this exact prompt into Tirion:

```text
Read build.md completely. Do not start coding until you have produced a short implementation plan for Phase 0 and Phase 1. Then execute Phase 0 only: scaffold package.json, tsconfig.json, vitest.config.ts, .env.example, sonar-project.properties, .github/workflows/ci.yml, and install @future-agi/omega-core, @future-agi/omega-sdk, @future-agi/omega-memory, zod, and dev dependencies (including fast-check). Inspect the installed TypeScript definitions under node_modules/@future-agi/omega-* and report the exact exported symbols for CommandSubagentRunner, LocalSandbox, defineWorkflow, AgentWorkflowRunner, SqliteMemoryStore, and runJson so we lock our imports accurately before starting Phase 1. Keep all SonarQube checks passing.
```
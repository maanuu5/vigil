import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type ShiftRunStatus =
  | "running"
  | "completed"
  | "interrupted"
  | "budget_stopped"
  | "STOPPED_QUOTA_EXHAUSTED";
export type AttemptSonarStatus =
  | "pending_gate"
  | "passed"
  | "gate_failed"
  | "gate_error"
  | "not_run";
export type SonarGateExecutionStatus =
  | "OK"
  | "ERROR"
  | "WARN"
  | "FAILED_TO_RUN"
  | "UNCONFIGURED";
export type WorkItemKind = "mutant" | "fuzz_crash";
export type WorkItemActiveStatus = "queued" | "triaging" | "patching" | "verifying";
export type WorkItemTerminalStatus = "killed" | "equivalent" | "escalated" | "bug_suspected";
export type WorkItemStatus = WorkItemActiveStatus | WorkItemTerminalStatus;

export const TERMINAL_STATUSES: ReadonlySet<WorkItemStatus> = new Set([
  "killed",
  "equivalent",
  "escalated",
  "bug_suspected",
]);

export const ACTIVE_STATUSES: ReadonlySet<WorkItemStatus> = new Set([
  "triaging",
  "patching",
  "verifying",
]);

export interface ShiftRunRecord {
  readonly runId: string;
  readonly targetRepo: string;
  readonly baseBranch: string;
  readonly shiftBranch: string;
  readonly status: ShiftRunStatus;
  readonly startedAt: string;
  readonly updatedAt: string;
  readonly finishedAt: string | null;
  readonly baselineScore: number | null;
  readonly finalScore: number | null;
  readonly baselineLineCoverage: number | null;
  readonly finalLineCoverage: number | null;
  readonly baselineKilled: number;
  readonly baselineSurvived: number;
  readonly totalMutants: number;
  readonly fuzzCrashesFound: number;
  readonly stopReason: string | null;
  readonly providerExhaustionJson: string | null;
  readonly sonarAnalysisId: string | null;
  readonly sonarCeTaskId: string | null;
  readonly sonarGateStatus: SonarGateExecutionStatus | null;
  readonly sonarGateConditionsJson: string | null;
  readonly sonarDashboardUrl: string | null;
  readonly sonarCommitSha: string | null;
  readonly sonarCheckedAt: string | null;
  readonly mergeReady: boolean | null;
  readonly configJson: string;
}

export interface FinalizeSonarGateInput {
  readonly qualityGateStatus: SonarGateExecutionStatus;
  readonly analysisId?: string;
  readonly ceTaskId?: string;
  readonly failingConditions?: readonly unknown[];
  readonly dashboardUrl?: string;
  readonly commitSha?: string;
  readonly checkedAt?: string;
  readonly mergeReady: boolean;
}

export interface CreateShiftRunInput {
  readonly runId: string;
  readonly targetRepo: string;
  readonly baseBranch: string;
  readonly shiftBranch: string;
  readonly configJson: string;
  readonly startedAt?: string;
}

export interface WorkItemSeed {
  readonly itemId: string;
  readonly kind?: WorkItemKind;
  readonly filePath: string;
  readonly mutatorName: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly startCol?: number;
  readonly endCol?: number;
  readonly originalCode: string;
  readonly replacementCode: string;
  readonly priorityScore: number;
  readonly sonarHotspot?: boolean;
  readonly sonarHotspotCount?: number;
  readonly sonarIssueCount?: number;
  readonly prioritizedBySonar?: boolean;
}

export interface WorkItemRecord {
  readonly runId: string;
  readonly itemId: string;
  readonly kind: WorkItemKind;
  readonly filePath: string;
  readonly mutatorName: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly startCol: number;
  readonly endCol: number;
  readonly originalCode: string;
  readonly replacementCode: string;
  readonly priorityScore: number;
  readonly sonarHotspot: boolean;
  readonly sonarHotspotCount: number;
  readonly sonarIssueCount: number;
  readonly prioritizedBySonar: boolean;
  readonly status: WorkItemStatus;
  readonly attempts: number;
  readonly worktreePath: string | null;
  readonly triageRationale: string | null;
  readonly finalCommitSha: string | null;
  readonly testDiffSnippet: string | null;
  readonly escalationReason: string | null;
  readonly updatedAt: string;
}

export interface WorkItemUpdatePatch {
  readonly status?: WorkItemStatus;
  readonly attempts?: number;
  readonly worktreePath?: string | null;
  readonly triageRationale?: string | null;
  readonly finalCommitSha?: string | null;
  readonly testDiffSnippet?: string | null;
  readonly escalationReason?: string | null;
}

export interface AttemptInput {
  readonly runId: string;
  readonly itemId: string;
  readonly attemptNumber: number;
  readonly provider?: string;
  readonly model?: string;
  readonly tirionSessionId?: string;
  readonly tirionOutcome?: string;
  readonly tokensIn?: number;
  readonly tokensOut?: number;
  readonly tokensTrimmed?: number;
  readonly diffGuardPassed?: boolean;
  readonly suitePassed?: boolean;
  readonly strykerKilled?: boolean;
  readonly sonarPassed?: boolean;
  readonly sonarStatus?: AttemptSonarStatus;
  readonly failureReason?: string;
  readonly durationMs?: number;
  readonly createdAt?: string;
}

export interface AttemptRecord {
  readonly id: number;
  readonly runId: string;
  readonly itemId: string;
  readonly attemptNumber: number;
  readonly provider: string | null;
  readonly model: string | null;
  readonly tirionSessionId: string | null;
  readonly tirionOutcome: string | null;
  readonly tokensIn: number;
  readonly tokensOut: number;
  readonly tokensTrimmed: number;
  readonly diffGuardPassed: boolean;
  readonly suitePassed: boolean;
  readonly strykerKilled: boolean;
  readonly sonarPassed: boolean;
  readonly sonarStatus: AttemptSonarStatus;
  readonly failureReason: string | null;
  readonly durationMs: number;
  readonly createdAt: string;
}

export interface CrashEventInput {
  readonly runId: string;
  readonly detectedAt?: string;
  readonly interruptedItemId?: string | null;
  readonly interruptedStage?: string | null;
  readonly orphanedWorktreeCleaned?: string | null;
  readonly completedBeforeCrash: number;
  readonly recoveryDurationMs: number;
}

export interface CrashEventRecord {
  readonly id: number;
  readonly runId: string;
  readonly detectedAt: string;
  readonly interruptedItemId: string | null;
  readonly interruptedStage: string | null;
  readonly orphanedWorktreeCleaned: string | null;
  readonly completedBeforeCrash: number;
  readonly recoveryDurationMs: number;
}

export interface RunSummary {
  readonly totalItems: number;
  readonly queued: number;
  readonly active: number;
  readonly killedMutants: number;
  readonly coveredFuzzCrashes: number;
  readonly equivalent: number;
  readonly escalated: number;
  readonly bugSuspected: number;
  readonly terminalCount: number;
  readonly tokensIn: number;
  readonly tokensOut: number;
  readonly tokensTrimmed: number;
  readonly tirionInvocations: number;
  readonly diffGuardViolations: number;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS shift_runs (
  run_id TEXT PRIMARY KEY,
  target_repo TEXT NOT NULL,
  base_branch TEXT NOT NULL,
  shift_branch TEXT NOT NULL,
  status TEXT NOT NULL,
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
  stop_reason TEXT,
  provider_exhaustion_json TEXT,
  sonar_analysis_id TEXT,
  sonar_ce_task_id TEXT,
  sonar_gate_status TEXT,
  sonar_gate_conditions_json TEXT,
  sonar_dashboard_url TEXT,
  sonar_commit_sha TEXT,
  sonar_checked_at TEXT,
  merge_ready INTEGER,
  config_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS work_items (
  run_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'mutant',
  file_path TEXT NOT NULL,
  mutator_name TEXT NOT NULL,
  start_line INTEGER NOT NULL,
  end_line INTEGER NOT NULL,
  start_col INTEGER NOT NULL DEFAULT 0,
  end_col INTEGER NOT NULL DEFAULT 0,
  original_code TEXT NOT NULL,
  replacement_code TEXT NOT NULL,
  priority_score REAL NOT NULL DEFAULT 0,
  sonar_hotspot INTEGER NOT NULL DEFAULT 0,
  sonar_hotspot_count INTEGER NOT NULL DEFAULT 0,
  sonar_issue_count INTEGER NOT NULL DEFAULT 0,
  prioritized_by_sonar INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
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
  sonar_status TEXT NOT NULL DEFAULT 'not_run',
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
`;

type SqlRow = Record<string, unknown>;

function mapShiftRun(row: SqlRow): ShiftRunRecord {
  return {
    runId: String(row.run_id),
    targetRepo: String(row.target_repo),
    baseBranch: String(row.base_branch),
    shiftBranch: String(row.shift_branch),
    status: String(row.status) as ShiftRunStatus,
    startedAt: String(row.started_at),
    updatedAt: String(row.updated_at),
    finishedAt: row.finished_at === null ? null : String(row.finished_at),
    baselineScore: row.baseline_score === null ? null : Number(row.baseline_score),
    finalScore: row.final_score === null ? null : Number(row.final_score),
    baselineLineCoverage:
      row.baseline_line_coverage === null ? null : Number(row.baseline_line_coverage),
    finalLineCoverage:
      row.final_line_coverage === null ? null : Number(row.final_line_coverage),
    baselineKilled: Number(row.baseline_killed ?? 0),
    baselineSurvived: Number(row.baseline_survived ?? 0),
    totalMutants: Number(row.total_mutants ?? 0),
    fuzzCrashesFound: Number(row.fuzz_crashes_found ?? 0),
    stopReason: row.stop_reason == null ? null : String(row.stop_reason),
    providerExhaustionJson:
      row.provider_exhaustion_json == null ? null : String(row.provider_exhaustion_json),
    sonarAnalysisId: row.sonar_analysis_id == null ? null : String(row.sonar_analysis_id),
    sonarCeTaskId: row.sonar_ce_task_id == null ? null : String(row.sonar_ce_task_id),
    sonarGateStatus:
      row.sonar_gate_status == null
        ? null
        : (String(row.sonar_gate_status) as SonarGateExecutionStatus),
    sonarGateConditionsJson:
      row.sonar_gate_conditions_json == null
        ? null
        : String(row.sonar_gate_conditions_json),
    sonarDashboardUrl:
      row.sonar_dashboard_url == null ? null : String(row.sonar_dashboard_url),
    sonarCommitSha: row.sonar_commit_sha == null ? null : String(row.sonar_commit_sha),
    sonarCheckedAt: row.sonar_checked_at == null ? null : String(row.sonar_checked_at),
    mergeReady: row.merge_ready == null ? null : Number(row.merge_ready) === 1,
    configJson: String(row.config_json),
  };
}

function mapWorkItem(row: SqlRow): WorkItemRecord {
  return {
    runId: String(row.run_id),
    itemId: String(row.item_id),
    kind: String(row.kind) as WorkItemKind,
    filePath: String(row.file_path),
    mutatorName: String(row.mutator_name),
    startLine: Number(row.start_line),
    endLine: Number(row.end_line),
    startCol: Number(row.start_col ?? 0),
    endCol: Number(row.end_col ?? 0),
    originalCode: String(row.original_code),
    replacementCode: String(row.replacement_code),
    priorityScore: Number(row.priority_score),
    sonarHotspot: Number(row.sonar_hotspot) === 1,
    sonarHotspotCount: Number(row.sonar_hotspot_count ?? 0),
    sonarIssueCount: Number(row.sonar_issue_count ?? 0),
    prioritizedBySonar: Number(row.prioritized_by_sonar ?? 0) === 1,
    status: String(row.status) as WorkItemStatus,
    attempts: Number(row.attempts),
    worktreePath: row.worktree_path === null ? null : String(row.worktree_path),
    triageRationale: row.triage_rationale === null ? null : String(row.triage_rationale),
    finalCommitSha: row.final_commit_sha === null ? null : String(row.final_commit_sha),
    testDiffSnippet: row.test_diff_snippet === null ? null : String(row.test_diff_snippet),
    escalationReason: row.escalation_reason === null ? null : String(row.escalation_reason),
    updatedAt: String(row.updated_at),
  };
}

function mapAttempt(row: SqlRow): AttemptRecord {
  return {
    id: Number(row.id),
    runId: String(row.run_id),
    itemId: String(row.item_id),
    attemptNumber: Number(row.attempt_number),
    provider: row.provider === null ? null : String(row.provider),
    model: row.model === null ? null : String(row.model),
    tirionSessionId: row.tirion_session_id === null ? null : String(row.tirion_session_id),
    tirionOutcome: row.tirion_outcome === null ? null : String(row.tirion_outcome),
    tokensIn: Number(row.tokens_in ?? 0),
    tokensOut: Number(row.tokens_out ?? 0),
    tokensTrimmed: Number(row.tokens_trimmed ?? 0),
    diffGuardPassed: Number(row.diff_guard_passed) === 1,
    suitePassed: Number(row.suite_passed) === 1,
    strykerKilled: Number(row.stryker_killed) === 1,
    sonarPassed: Number(row.sonar_passed) === 1,
    sonarStatus:
      row.sonar_status == null
        ? Number(row.sonar_passed) === 1
          ? "passed"
          : "not_run"
        : (String(row.sonar_status) as AttemptSonarStatus),
    failureReason: row.failure_reason === null ? null : String(row.failure_reason),
    durationMs: Number(row.duration_ms ?? 0),
    createdAt: String(row.created_at),
  };
}

function mapCrashEvent(row: SqlRow): CrashEventRecord {
  return {
    id: Number(row.id),
    runId: String(row.run_id),
    detectedAt: String(row.detected_at),
    interruptedItemId:
      row.interrupted_item_id === null ? null : String(row.interrupted_item_id),
    interruptedStage:
      row.interrupted_stage === null ? null : String(row.interrupted_stage),
    orphanedWorktreeCleaned:
      row.orphaned_worktree_cleaned === null
        ? null
        : String(row.orphaned_worktree_cleaned),
    completedBeforeCrash: Number(row.completed_before_crash),
    recoveryDurationMs: Number(row.recovery_duration_ms),
  };
}

/**
 * Durable SQLite state store backed by Node's built-in node:sqlite in WAL mode.
 */
export class VigilStateStore {
  private readonly db: DatabaseSync;

  constructor(databasePath: string) {
    if (databasePath !== ":memory:") {
      fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    }
    this.db = new DatabaseSync(databasePath);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA busy_timeout = 5000;");
    this.db.exec(SCHEMA_SQL);
    this.ensureSchemaMigrations();
  }

  private ensureSchemaMigrations(): void {
    const migrations: Record<string, readonly { name: string; ddl: string }[]> = {
      shift_runs: [
        { name: "stop_reason", ddl: "TEXT" },
        { name: "provider_exhaustion_json", ddl: "TEXT" },
        { name: "sonar_analysis_id", ddl: "TEXT" },
        { name: "sonar_ce_task_id", ddl: "TEXT" },
        { name: "sonar_gate_status", ddl: "TEXT" },
        { name: "sonar_gate_conditions_json", ddl: "TEXT" },
        { name: "sonar_dashboard_url", ddl: "TEXT" },
        { name: "sonar_commit_sha", ddl: "TEXT" },
        { name: "sonar_checked_at", ddl: "TEXT" },
        { name: "merge_ready", ddl: "INTEGER" },
      ],
      work_items: [
        { name: "sonar_hotspot_count", ddl: "INTEGER NOT NULL DEFAULT 0" },
        { name: "sonar_issue_count", ddl: "INTEGER NOT NULL DEFAULT 0" },
        { name: "prioritized_by_sonar", ddl: "INTEGER NOT NULL DEFAULT 0" },
      ],
      attempts: [{ name: "sonar_status", ddl: "TEXT NOT NULL DEFAULT 'not_run'" }],
    };

    for (const [table, cols] of Object.entries(migrations)) {
      const existing = new Set(
        (this.db.prepare(`PRAGMA table_info(${table})`).all() as SqlRow[]).map((r) =>
          String(r.name),
        ),
      );
      for (const col of cols) {
        if (!existing.has(col.name)) {
          this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${col.name} ${col.ddl};`);
        }
      }
    }
  }

  private withTransaction<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE;");
    try {
      const result = fn();
      this.db.exec("COMMIT;");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK;");
      throw error;
    }
  }

  createRun(input: CreateShiftRunInput): ShiftRunRecord {
    const now = input.startedAt ?? new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO shift_runs (
          run_id, target_repo, base_branch, shift_branch, status,
          started_at, updated_at, config_json
        ) VALUES (?, ?, ?, ?, 'running', ?, ?, ?)`,
      )
      .run(
        input.runId,
        input.targetRepo,
        input.baseBranch,
        input.shiftBranch,
        now,
        now,
        input.configJson,
      );
    const created = this.getRun(input.runId);
    if (!created) {
      throw new Error(`Failed to load newly created run: ${input.runId}`);
    }
    return created;
  }

  getRun(runId: string): ShiftRunRecord | undefined {
    const row = this.db
      .prepare("SELECT * FROM shift_runs WHERE run_id = ?")
      .get(runId) as SqlRow | undefined;
    return row ? mapShiftRun(row) : undefined;
  }

  getLatestRun(targetRepo?: string): ShiftRunRecord | undefined {
    const row = targetRepo
      ? (this.db
          .prepare(
            `SELECT * FROM shift_runs
             WHERE target_repo = ?
             ORDER BY started_at DESC LIMIT 1`,
          )
          .get(targetRepo) as SqlRow | undefined)
      : (this.db
          .prepare("SELECT * FROM shift_runs ORDER BY started_at DESC LIMIT 1")
          .get() as SqlRow | undefined);
    return row ? mapShiftRun(row) : undefined;
  }

  findRunningRun(targetRepo: string, explicitRunId?: string): ShiftRunRecord | undefined {
    if (explicitRunId) {
      const row = this.db
        .prepare("SELECT * FROM shift_runs WHERE run_id = ? AND status = 'running'")
        .get(explicitRunId) as SqlRow | undefined;
      return row ? mapShiftRun(row) : undefined;
    }
    const row = this.db
      .prepare(
        `SELECT * FROM shift_runs
         WHERE target_repo = ? AND status = 'running'
         ORDER BY started_at DESC LIMIT 1`,
      )
      .get(targetRepo) as SqlRow | undefined;
    return row ? mapShiftRun(row) : undefined;
  }

  updateRunStatus(
    runId: string,
    status: ShiftRunStatus,
    finishedAt?: string,
    stopReason?: string,
    providerExhaustionJson?: string,
  ): void {
    const now = new Date().toISOString();
    const resolvedFinish =
      status === "running" ? null : (finishedAt ?? now);
    this.db
      .prepare(
        `UPDATE shift_runs
         SET status = ?, updated_at = ?, finished_at = ?,
             stop_reason = COALESCE(?, stop_reason),
             provider_exhaustion_json = COALESCE(?, provider_exhaustion_json)
         WHERE run_id = ?`,
      )
      .run(
        status,
        now,
        resolvedFinish,
        stopReason ?? null,
        providerExhaustionJson ?? null,
        runId,
      );
  }

  finalizeSonarGate(runId: string, gate: FinalizeSonarGateInput): void {
    const checkedAt = gate.checkedAt ?? new Date().toISOString();
    const conditionsJson = gate.failingConditions
      ? JSON.stringify(gate.failingConditions)
      : null;

    let pendingNextStatus: AttemptSonarStatus | null = null;
    let passedFlag = 0;
    if (gate.qualityGateStatus === "OK" && gate.mergeReady) {
      pendingNextStatus = "passed";
      passedFlag = 1;
    } else if (
      gate.qualityGateStatus === "ERROR" ||
      gate.qualityGateStatus === "WARN"
    ) {
      pendingNextStatus = "gate_failed";
    } else if (gate.qualityGateStatus === "FAILED_TO_RUN") {
      pendingNextStatus = "gate_error";
    }

    this.withTransaction(() => {
      this.db
        .prepare(
          `UPDATE shift_runs SET
            sonar_analysis_id = ?,
            sonar_ce_task_id = ?,
            sonar_gate_status = ?,
            sonar_gate_conditions_json = ?,
            sonar_dashboard_url = ?,
            sonar_commit_sha = ?,
            sonar_checked_at = ?,
            merge_ready = ?,
            updated_at = ?
          WHERE run_id = ?`,
        )
        .run(
          gate.analysisId ?? null,
          gate.ceTaskId ?? null,
          gate.qualityGateStatus,
          conditionsJson,
          gate.dashboardUrl ?? null,
          gate.commitSha ?? null,
          checkedAt,
          gate.mergeReady ? 1 : 0,
          checkedAt,
          runId,
        );

      if (pendingNextStatus !== null) {
        this.db
          .prepare(
            `UPDATE attempts
             SET sonar_status = ?, sonar_passed = ?
             WHERE run_id = ? AND sonar_status = 'pending_gate'`,
          )
          .run(pendingNextStatus, passedFlag, runId);
      }
    });
  }

  updateRunMetrics(
    runId: string,
    metrics: {
      readonly baselineScore?: number | null;
      readonly finalScore?: number | null;
      readonly baselineLineCoverage?: number | null;
      readonly finalLineCoverage?: number | null;
      readonly baselineKilled?: number;
      readonly baselineSurvived?: number;
      readonly totalMutants?: number;
      readonly fuzzCrashesFound?: number;
    },
  ): void {
    const current = this.getRun(runId);
    if (!current) {
      throw new Error(`Cannot update metrics for missing run: ${runId}`);
    }
    this.db
      .prepare(
        `UPDATE shift_runs SET
          baseline_score = ?,
          final_score = ?,
          baseline_line_coverage = ?,
          final_line_coverage = ?,
          baseline_killed = ?,
          baseline_survived = ?,
          total_mutants = ?,
          fuzz_crashes_found = ?,
          updated_at = ?
        WHERE run_id = ?`,
      )
      .run(
        metrics.baselineScore !== undefined ? metrics.baselineScore : current.baselineScore,
        metrics.finalScore !== undefined ? metrics.finalScore : current.finalScore,
        metrics.baselineLineCoverage !== undefined
          ? metrics.baselineLineCoverage
          : current.baselineLineCoverage,
        metrics.finalLineCoverage !== undefined
          ? metrics.finalLineCoverage
          : current.finalLineCoverage,
        metrics.baselineKilled ?? current.baselineKilled,
        metrics.baselineSurvived ?? current.baselineSurvived,
        metrics.totalMutants ?? current.totalMutants,
        metrics.fuzzCrashesFound ?? current.fuzzCrashesFound,
        new Date().toISOString(),
        runId,
      );
  }

  seedWorkItems(runId: string, items: readonly WorkItemSeed[]): number {
    const now = new Date().toISOString();
    return this.withTransaction(() => {
      const stmt = this.db.prepare(
        `INSERT OR IGNORE INTO work_items (
          run_id, item_id, kind, file_path, mutator_name,
          start_line, end_line, start_col, end_col,
          original_code, replacement_code, priority_score,
          sonar_hotspot, sonar_hotspot_count, sonar_issue_count, prioritized_by_sonar,
          status, attempts, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 0, ?)`,
      );
      let inserted = 0;
      for (const item of items) {
        const result = stmt.run(
          runId,
          item.itemId,
          item.kind ?? "mutant",
          item.filePath,
          item.mutatorName,
          item.startLine,
          item.endLine,
          item.startCol ?? 0,
          item.endCol ?? 0,
          item.originalCode,
          item.replacementCode,
          item.priorityScore,
          item.sonarHotspot ? 1 : 0,
          item.sonarHotspotCount ?? 0,
          item.sonarIssueCount ?? 0,
          item.prioritizedBySonar ? 1 : 0,
          now,
        );
        inserted += Number(result.changes);
      }
      return inserted;
    });
  }

  getWorkItem(runId: string, itemId: string): WorkItemRecord | undefined {
    const row = this.db
      .prepare("SELECT * FROM work_items WHERE run_id = ? AND item_id = ?")
      .get(runId, itemId) as SqlRow | undefined;
    return row ? mapWorkItem(row) : undefined;
  }

  listWorkItems(runId: string, status?: WorkItemStatus): WorkItemRecord[] {
    const rows = status
      ? (this.db
          .prepare(
            `SELECT * FROM work_items
             WHERE run_id = ? AND status = ?
             ORDER BY priority_score DESC, item_id ASC`,
          )
          .all(runId, status) as SqlRow[])
      : (this.db
          .prepare(
            `SELECT * FROM work_items
             WHERE run_id = ?
             ORDER BY priority_score DESC, item_id ASC`,
          )
          .all(runId) as SqlRow[]);
    return rows.map(mapWorkItem);
  }

  getNextQueuedItem(runId: string): WorkItemRecord | undefined {
    const row = this.db
      .prepare(
        `SELECT * FROM work_items
         WHERE run_id = ? AND status = 'queued'
         ORDER BY priority_score DESC, item_id ASC
         LIMIT 1`,
      )
      .get(runId) as SqlRow | undefined;
    return row ? mapWorkItem(row) : undefined;
  }

  updateWorkItem(runId: string, itemId: string, patch: WorkItemUpdatePatch): WorkItemRecord {
    return this.withTransaction(() => {
      const current = this.getWorkItem(runId, itemId);
      if (!current) {
        throw new Error(`Work item not found: ${runId}/${itemId}`);
      }
      if (TERMINAL_STATUSES.has(current.status) && patch.status !== undefined && patch.status !== current.status) {
        throw new Error(
          `Cannot transition terminal work item ${itemId} from ${current.status} to ${patch.status}`,
        );
      }

      const now = new Date().toISOString();
      this.db
        .prepare(
          `UPDATE work_items SET
            status = ?,
            attempts = ?,
            worktree_path = ?,
            triage_rationale = ?,
            final_commit_sha = ?,
            test_diff_snippet = ?,
            escalation_reason = ?,
            updated_at = ?
          WHERE run_id = ? AND item_id = ?`,
        )
        .run(
          patch.status ?? current.status,
          patch.attempts ?? current.attempts,
          patch.worktreePath !== undefined ? patch.worktreePath : current.worktreePath,
          patch.triageRationale !== undefined
            ? patch.triageRationale
            : current.triageRationale,
          patch.finalCommitSha !== undefined ? patch.finalCommitSha : current.finalCommitSha,
          patch.testDiffSnippet !== undefined
            ? patch.testDiffSnippet
            : current.testDiffSnippet,
          patch.escalationReason !== undefined
            ? patch.escalationReason
            : current.escalationReason,
          now,
          runId,
          itemId,
        );

      const updated = this.getWorkItem(runId, itemId);
      if (!updated) {
        throw new Error(`Work item disappeared after update: ${runId}/${itemId}`);
      }
      return updated;
    });
  }

  recordAttempt(input: AttemptInput): AttemptRecord {
    const createdAt = input.createdAt ?? new Date().toISOString();
    const resolvedSonarStatus: AttemptSonarStatus =
      input.sonarStatus ?? (input.sonarPassed ? "passed" : "not_run");
    const sonarPassedInt = resolvedSonarStatus === "passed" || input.sonarPassed ? 1 : 0;
    const result = this.db
      .prepare(
        `INSERT INTO attempts (
          run_id, item_id, attempt_number, provider, model,
          tirion_session_id, tirion_outcome,
          tokens_in, tokens_out, tokens_trimmed,
          diff_guard_passed, suite_passed, stryker_killed, sonar_passed, sonar_status,
          failure_reason, duration_ms, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.runId,
        input.itemId,
        input.attemptNumber,
        input.provider ?? null,
        input.model ?? null,
        input.tirionSessionId ?? null,
        input.tirionOutcome ?? null,
        input.tokensIn ?? 0,
        input.tokensOut ?? 0,
        input.tokensTrimmed ?? 0,
        input.diffGuardPassed ? 1 : 0,
        input.suitePassed ? 1 : 0,
        input.strykerKilled ? 1 : 0,
        sonarPassedInt,
        resolvedSonarStatus,
        input.failureReason ?? null,
        input.durationMs ?? 0,
        createdAt,
      );

    const row = this.db
      .prepare("SELECT * FROM attempts WHERE id = ?")
      .get(Number(result.lastInsertRowid)) as SqlRow;
    return mapAttempt(row);
  }

  listAttempts(runId: string, itemId?: string): AttemptRecord[] {
    const rows = itemId
      ? (this.db
          .prepare(
            "SELECT * FROM attempts WHERE run_id = ? AND item_id = ? ORDER BY attempt_number ASC, id ASC",
          )
          .all(runId, itemId) as SqlRow[])
      : (this.db
          .prepare("SELECT * FROM attempts WHERE run_id = ? ORDER BY id ASC")
          .all(runId) as SqlRow[]);
    return rows.map(mapAttempt);
  }

  recordCrashEvent(input: CrashEventInput): CrashEventRecord {
    const detectedAt = input.detectedAt ?? new Date().toISOString();
    const result = this.db
      .prepare(
        `INSERT INTO crash_events (
          run_id, detected_at, interrupted_item_id, interrupted_stage,
          orphaned_worktree_cleaned, completed_before_crash, recovery_duration_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.runId,
        detectedAt,
        input.interruptedItemId ?? null,
        input.interruptedStage ?? null,
        input.orphanedWorktreeCleaned ?? null,
        input.completedBeforeCrash,
        input.recoveryDurationMs,
      );
    const row = this.db
      .prepare("SELECT * FROM crash_events WHERE id = ?")
      .get(Number(result.lastInsertRowid)) as SqlRow;
    return mapCrashEvent(row);
  }

  listCrashEvents(runId: string): CrashEventRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM crash_events WHERE run_id = ? ORDER BY id ASC")
      .all(runId) as SqlRow[];
    return rows.map(mapCrashEvent);
  }

  getRunSummary(runId: string): RunSummary {
    const items = this.listWorkItems(runId);
    const attempts = this.listAttempts(runId);

    const summary = {
      totalItems: items.length,
      queued: 0,
      active: 0,
      killedMutants: 0,
      coveredFuzzCrashes: 0,
      equivalent: 0,
      escalated: 0,
      bugSuspected: 0,
      terminalCount: 0,
      tokensIn: 0,
      tokensOut: 0,
      tokensTrimmed: 0,
      tirionInvocations: attempts.length,
      diffGuardViolations: 0,
    };

    for (const item of items) {
      tallyWorkItem(summary, item);
    }

    for (const attempt of attempts) {
      summary.tokensIn += attempt.tokensIn;
      summary.tokensOut += attempt.tokensOut;
      summary.tokensTrimmed += attempt.tokensTrimmed;
      if (!attempt.diffGuardPassed && attempt.failureReason?.includes("Diff guard")) {
        summary.diffGuardViolations += 1;
      }
    }

    return summary;
  }

  close(): void {
    this.db.close();
  }
}

function tallyWorkItem(
  summary: {
    queued: number;
    active: number;
    killedMutants: number;
    coveredFuzzCrashes: number;
    equivalent: number;
    escalated: number;
    bugSuspected: number;
    terminalCount: number;
  },
  item: WorkItemRecord,
): void {
  if (item.status === "queued") {
    summary.queued += 1;
    return;
  }
  if (ACTIVE_STATUSES.has(item.status)) {
    summary.active += 1;
    return;
  }
  summary.terminalCount += 1;
  if (item.status === "killed") {
    if (item.kind === "fuzz_crash") {
      summary.coveredFuzzCrashes += 1;
    } else {
      summary.killedMutants += 1;
    }
  } else if (item.status === "equivalent") {
    summary.equivalent += 1;
  } else if (item.status === "escalated") {
    summary.escalated += 1;
  } else if (item.status === "bug_suspected") {
    summary.bugSuspected += 1;
  }
}

import fs from "node:fs";
import path from "node:path";

export type LogAgentRole =
  | "system"
  | "recovery"
  | "scanner"
  | "triage"
  | "author"
  | "verifier"
  | "provider"
  | "report";

export interface ShiftLogInput {
  readonly runId: string;
  readonly agent: LogAgentRole;
  readonly event: string;
  readonly message: string;
  readonly itemId?: string;
  readonly durationMs?: number;
  readonly tokens?: number;
  readonly commitSha?: string;
  readonly details?: Record<string, unknown>;
  readonly timestamp?: Date;
}

export interface ShiftLogEntry {
  readonly ts: string;
  readonly runId: string;
  readonly agent: LogAgentRole;
  readonly event: string;
  readonly itemId?: string;
  readonly durationMs?: number;
  readonly tokens?: number;
  readonly commitSha?: string;
  readonly details?: Record<string, unknown>;
  readonly message: string;
}

export interface LoggerOptions {
  readonly runsDir: string;
  readonly logFileName?: string;
  readonly jsonlFileName?: string;
  readonly echoToStdout?: boolean;
}

function formatTimeOfDay(date: Date): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function formatAgentTag(agent: LogAgentRole): string {
  return `[${agent}]`.padEnd(11, " ");
}

/**
 * Dual shift logger that writes aligned human-readable lines to night-shift.log
 * and structured JSON events to night-shift.jsonl synchronously.
 */
export class NightShiftLogger {
  readonly logPath: string;
  readonly jsonlPath: string;
  private readonly echoToStdout: boolean;

  constructor(options: LoggerOptions) {
    fs.mkdirSync(options.runsDir, { recursive: true });
    this.logPath = path.join(options.runsDir, options.logFileName ?? "night-shift.log");
    this.jsonlPath = path.join(options.runsDir, options.jsonlFileName ?? "night-shift.jsonl");
    this.echoToStdout = options.echoToStdout ?? false;
  }

  log(input: ShiftLogInput): ShiftLogEntry {
    const now = input.timestamp ?? new Date();
    const entry: ShiftLogEntry = {
      ts: now.toISOString(),
      runId: input.runId,
      agent: input.agent,
      event: input.event,
      ...(input.itemId !== undefined ? { itemId: input.itemId } : {}),
      ...(input.durationMs !== undefined ? { durationMs: input.durationMs } : {}),
      ...(input.tokens !== undefined ? { tokens: input.tokens } : {}),
      ...(input.commitSha !== undefined ? { commitSha: input.commitSha } : {}),
      ...(input.details !== undefined ? { details: input.details } : {}),
      message: input.message,
    };

    const textLine = `${formatTimeOfDay(now)} ${formatAgentTag(input.agent)} ${input.message}`;
    fs.appendFileSync(this.logPath, `${textLine}\n`, "utf8");
    fs.appendFileSync(this.jsonlPath, `${JSON.stringify(entry)}\n`, "utf8");

    if (this.echoToStdout) {
      process.stdout.write(`${textLine}\n`);
    }

    return entry;
  }
}

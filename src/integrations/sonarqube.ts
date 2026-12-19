import { z } from "zod";

const SonarIssueSchema = z.object({
  key: z.string(),
  severity: z.string().optional(),
  component: z.string(),
  line: z.number().int().optional(),
  message: z.string().optional(),
});

const SonarIssuesResponseSchema = z.object({
  total: z.number().optional(),
  issues: z.array(SonarIssueSchema).default([]),
});

const SonarHotspotItemSchema = z.object({
  key: z.string(),
  component: z.string(),
  status: z.string().optional(),
  line: z.number().int().optional(),
});

const SonarHotspotsResponseSchema = z.object({
  hotspots: z.array(SonarHotspotItemSchema).optional().default([]),
});

const SonarMeasureSchema = z.object({
  metric: z.string(),
  value: z.string().optional(),
});

const SonarComponentSchema = z.object({
  key: z.string(),
  path: z.string().optional(),
  measures: z.array(SonarMeasureSchema).default([]),
});

const SonarComponentTreeResponseSchema = z.object({
  components: z.array(SonarComponentSchema).default([]),
});

const SonarConditionSchema = z.object({
  status: z.string(),
  metricKey: z.string(),
  comparator: z.string().optional(),
  actualValue: z.string().optional(),
  errorThreshold: z.string().optional(),
});

const SonarQualityGateResponseSchema = z.object({
  projectStatus: z.object({
    status: z.string(),
    conditions: z.array(SonarConditionSchema).optional().default([]),
  }),
});

const SonarCeTaskResponseSchema = z.object({
  task: z.object({
    id: z.string(),
    status: z.string(),
    analysisId: z.string().optional(),
    errorMessage: z.string().optional(),
  }),
});

export interface FileHotspotMetrics {
  readonly filePath: string;
  readonly issueCount: number;
  readonly hotspotCount: number;
  readonly cognitiveComplexity: number;
  readonly coverage: number | null;
  readonly ncloc: number;
  readonly isHotspot: boolean;
}

export interface SonarHotspotReport {
  readonly available: boolean;
  readonly files: ReadonlyMap<string, FileHotspotMetrics>;
  readonly errorReason?: string;
}

export interface QualityGateCondition {
  readonly metricKey: string;
  readonly status: string;
  readonly comparator?: string;
  readonly actualValue?: string;
  readonly errorThreshold?: string;
}

export interface SonarQualityGateReport {
  readonly available: boolean;
  readonly status: "OK" | "ERROR" | "WARN" | "UNKNOWN";
  readonly passed: boolean;
  readonly errorReason?: string;
  readonly analysisId?: string;
  readonly failingConditions?: readonly QualityGateCondition[];
  readonly dashboardUrl?: string;
}

export interface SonarReportTaskInfo {
  readonly projectKey?: string;
  readonly ceTaskId?: string;
  readonly ceTaskUrl?: string;
  readonly dashboardUrl?: string;
}

export interface SonarCePollResult {
  readonly status: "SUCCESS" | "FAILED" | "CANCELED" | "TIMEOUT";
  readonly analysisId?: string;
  readonly errorMessage?: string;
}

export type FetchLike = (
  input: string | URL,
  init?: RequestInit,
) => Promise<Response>;

export interface SonarQubeClientOptions {
  readonly baseUrl?: string;
  readonly projectKey?: string;
  readonly token?: string;
  readonly targetSubdir?: string;
  readonly fetchFn?: FetchLike;
  readonly sleepFn?: (ms: number) => Promise<void>;
}

/**
 * Normalizes a SonarQube component key or file path into a target-relative POSIX path.
 */
export function normalizeSonarPath(rawPath: string, targetSubdir?: string): string {
  let clean = rawPath.replaceAll("\\", "/").replace(/^\.\//, "");
  while (clean.startsWith("/")) {
    clean = clean.slice(1);
  }
  if (targetSubdir) {
    const cleanSubdir = stripTrailingSlashes(targetSubdir.replaceAll("\\", "/"));
    if (cleanSubdir.length > 0 && clean.startsWith(`${cleanSubdir}/`)) {
      clean = clean.slice(cleanSubdir.length + 1);
    }
  }
  return clean;
}

function parseNumericMeasure(
  measures: readonly z.infer<typeof SonarMeasureSchema>[],
  metric: string,
): number | null {
  const entry = measures.find((m) => m.metric === metric);
  if (!entry || entry.value === undefined) {
    return null;
  }
  const parsed = Number.parseFloat(entry.value);
  return Number.isFinite(parsed) ? parsed : null;
}

function stripProjectPrefix(
  componentKey: string,
  projectKey: string,
  targetSubdir?: string,
): string {
  const prefix = `${projectKey}:`;
  const raw = componentKey.startsWith(prefix)
    ? componentKey.slice(prefix.length)
    : componentKey;
  return normalizeSonarPath(raw, targetSubdir);
}

function stripTrailingSlashes(url: string): string {
  let result = url;
  while (result.endsWith("/")) {
    result = result.slice(0, -1);
  }
  return result;
}

/**
 * Parses `.scannerwork/report-task.txt` emitted by `sonar-scanner`.
 */
export function parseReportTaskTxt(content: string): SonarReportTaskInfo {
  const map = new Map<string, string>();
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (val.length > 0) {
      map.set(key, val);
    }
  }
  return {
    projectKey: map.get("projectKey"),
    ceTaskId: map.get("ceTaskId"),
    ceTaskUrl: map.get("ceTaskUrl"),
    dashboardUrl: map.get("dashboardUrl"),
  };
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function mapQualityGateResponse(
  data: z.infer<typeof SonarQualityGateResponseSchema>,
  dashboardUrl: string,
  analysisId?: string,
): SonarQualityGateReport {
  const rawStatus = data.projectStatus.status.toUpperCase();
  const status =
    rawStatus === "OK" || rawStatus === "ERROR" || rawStatus === "WARN"
      ? rawStatus
      : "UNKNOWN";
  const failingConditions = data.projectStatus.conditions
    .filter((c) => c.status.toUpperCase() !== "OK")
    .map((c) => ({
      metricKey: c.metricKey,
      status: c.status,
      comparator: c.comparator,
      actualValue: c.actualValue,
      errorThreshold: c.errorThreshold,
    }));

  return {
    available: true,
    status,
    passed: status === "OK",
    ...(analysisId ? { analysisId } : {}),
    ...(failingConditions.length > 0 ? { failingConditions } : {}),
    dashboardUrl,
  };
}

/**
 * Lightweight SonarQube Cloud REST client using native fetch with graceful offline fallback.
 */
export class SonarQubeClient {
  private readonly baseUrl: string;
  private readonly projectKey?: string;
  private readonly token?: string;
  private readonly targetSubdir?: string;
  private readonly fetchFn: FetchLike;
  private readonly sleepFn: (ms: number) => Promise<void>;

  constructor(options: SonarQubeClientOptions = {}) {
    this.baseUrl = stripTrailingSlashes(options.baseUrl ?? "https://sonarcloud.io");
    this.projectKey = options.projectKey;
    this.token = options.token;
    this.targetSubdir = options.targetSubdir;
    this.fetchFn = options.fetchFn ?? fetch;
    this.sleepFn = options.sleepFn ?? defaultSleep;
  }

  getDashboardUrl(projectKey = this.projectKey): string | undefined {
    if (!projectKey) {
      return undefined;
    }
    return `${this.baseUrl}/dashboard?id=${encodeURIComponent(projectKey)}`;
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }
    return headers;
  }

  private async getJson<T>(url: string, schema: z.ZodType<T>): Promise<T> {
    const response = await this.fetchFn(url, {
      method: "GET",
      headers: this.buildHeaders(),
    });
    if (!response.ok) {
      throw new Error(`SonarQube API ${response.status} ${response.statusText}`);
    }
    const payload = (await response.json()) as unknown;
    return schema.parse(payload);
  }

  private async safeFetchSecurityHotspots(encodedProject: string): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (!this.projectKey) {
      return counts;
    }
    try {
      const hotspotsUrl = `${this.baseUrl}/api/hotspots/search?projectKey=${encodedProject}&ps=100`;
      const data = await this.getJson(hotspotsUrl, SonarHotspotsResponseSchema);
      for (const hotspot of data.hotspots) {
        const filePath = stripProjectPrefix(hotspot.component, this.projectKey, this.targetSubdir);
        counts.set(filePath, (counts.get(filePath) ?? 0) + 1);
      }
    } catch {
      // Optional endpoint; degrade cleanly without masking issues/measures data.
    }
    return counts;
  }

  async fetchFileHotspots(): Promise<SonarHotspotReport> {
    if (!this.projectKey) {
      return { available: false, files: new Map(), errorReason: "TARGET_SONAR_PROJECT_KEY unset" };
    }

    const encodedProject = encodeURIComponent(this.projectKey);
    const issuesUrl = `${this.baseUrl}/api/issues/search?componentKeys=${encodedProject}&resolved=false&ps=100`;
    const treeUrl = `${this.baseUrl}/api/measures/component_tree?component=${encodedProject}&metricKeys=cognitive_complexity,coverage,ncloc&qualifiers=FIL&ps=100`;

    try {
      const [issuesData, treeData, securityHotspots] = await Promise.all([
        this.getJson(issuesUrl, SonarIssuesResponseSchema),
        this.getJson(treeUrl, SonarComponentTreeResponseSchema),
        this.safeFetchSecurityHotspots(encodedProject),
      ]);

      const issueCounts = new Map<string, number>();
      for (const issue of issuesData.issues) {
        const filePath = stripProjectPrefix(issue.component, this.projectKey, this.targetSubdir);
        issueCounts.set(filePath, (issueCounts.get(filePath) ?? 0) + 1);
      }

      const files = new Map<string, FileHotspotMetrics>();
      for (const component of treeData.components) {
        const filePath = component.path
          ? normalizeSonarPath(component.path, this.targetSubdir)
          : stripProjectPrefix(component.key, this.projectKey, this.targetSubdir);
        const complexity = parseNumericMeasure(component.measures, "cognitive_complexity") ?? 0;
        const coverage = parseNumericMeasure(component.measures, "coverage");
        const ncloc = parseNumericMeasure(component.measures, "ncloc") ?? 0;
        const issueCount = issueCounts.get(filePath) ?? 0;
        const secHotspotCount = securityHotspots.get(filePath) ?? 0;
        const isHotspot =
          issueCount > 0 ||
          secHotspotCount > 0 ||
          complexity >= 15 ||
          (coverage !== null && coverage < 80);
        const hotspotCount = secHotspotCount > 0 ? secHotspotCount : isHotspot ? 1 : 0;

        files.set(filePath, {
          filePath,
          issueCount,
          hotspotCount,
          cognitiveComplexity: complexity,
          coverage,
          ncloc,
          isHotspot,
        });
      }

      return { available: true, files };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return { available: false, files: new Map(), errorReason: reason };
    }
  }

  async fetchQualityGateStatus(): Promise<SonarQualityGateReport> {
    if (!this.projectKey) {
      return {
        available: false,
        status: "UNKNOWN",
        passed: false,
        errorReason: "TARGET_SONAR_PROJECT_KEY unset",
      };
    }

    const encodedProject = encodeURIComponent(this.projectKey);
    const url = `${this.baseUrl}/api/qualitygates/project_status?projectKey=${encodedProject}`;
    const dashboardUrl = this.getDashboardUrl() ?? "";
    try {
      const data = await this.getJson(url, SonarQualityGateResponseSchema);
      return mapQualityGateResponse(data, dashboardUrl);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return {
        available: false,
        status: "UNKNOWN",
        passed: false,
        dashboardUrl,
        errorReason: reason,
      };
    }
  }

  async fetchQualityGateByAnalysisId(analysisId: string): Promise<SonarQualityGateReport> {
    const dashboardUrl = this.getDashboardUrl() ?? "";
    const url = `${this.baseUrl}/api/qualitygates/project_status?analysisId=${encodeURIComponent(analysisId)}`;
    try {
      const data = await this.getJson(url, SonarQualityGateResponseSchema);
      return mapQualityGateResponse(data, dashboardUrl, analysisId);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return {
        available: false,
        status: "UNKNOWN",
        passed: false,
        analysisId,
        dashboardUrl,
        errorReason: reason,
      };
    }
  }

  async pollCeTask(
    ceTaskId: string,
    options: { readonly pollIntervalMs?: number; readonly timeoutMs?: number } = {},
  ): Promise<SonarCePollResult> {
    const pollIntervalMs = options.pollIntervalMs ?? 2_000;
    const timeoutMs = options.timeoutMs ?? 120_000;
    const deadline = Date.now() + timeoutMs;
    const url = `${this.baseUrl}/api/ce/task?id=${encodeURIComponent(ceTaskId)}`;

    while (Date.now() <= deadline) {
      const data = await this.getJson(url, SonarCeTaskResponseSchema);
      const status = data.task.status.toUpperCase();
      if (status === "SUCCESS") {
        return { status: "SUCCESS", analysisId: data.task.analysisId };
      }
      if (status === "FAILED" || status === "CANCELED") {
        return { status, errorMessage: data.task.errorMessage };
      }
      if (Date.now() + pollIntervalMs > deadline) {
        break;
      }
      await this.sleepFn(pollIntervalMs);
    }

    return {
      status: "TIMEOUT",
      errorMessage: `Compute Engine task ${ceTaskId} timed out after ${timeoutMs}ms`,
    };
  }
}

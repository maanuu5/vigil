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

const SonarQualityGateResponseSchema = z.object({
  projectStatus: z.object({
    status: z.string(),
    conditions: z
      .array(
        z.object({
          status: z.string(),
          metricKey: z.string(),
          actualValue: z.string().optional(),
          errorThreshold: z.string().optional(),
        }),
      )
      .optional(),
  }),
});

export interface FileHotspotMetrics {
  readonly filePath: string;
  readonly issueCount: number;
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

export interface SonarQualityGateReport {
  readonly available: boolean;
  readonly status: "OK" | "ERROR" | "WARN" | "UNKNOWN";
  readonly passed: boolean;
  readonly errorReason?: string;
}

export type FetchLike = (
  input: string | URL,
  init?: RequestInit,
) => Promise<Response>;

export interface SonarQubeClientOptions {
  readonly baseUrl?: string;
  readonly projectKey?: string;
  readonly token?: string;
  readonly fetchFn?: FetchLike;
}

function normalizePath(rawPath: string): string {
  return rawPath.replaceAll("\\", "/").replace(/^\.\//, "");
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

function stripProjectPrefix(componentKey: string, projectKey: string): string {
  const prefix = `${projectKey}:`;
  const raw = componentKey.startsWith(prefix)
    ? componentKey.slice(prefix.length)
    : componentKey;
  return normalizePath(raw);
}

function stripTrailingSlashes(url: string): string {
  let result = url;
  while (result.endsWith("/")) {
    result = result.slice(0, -1);
  }
  return result;
}

/**
 * Lightweight SonarQube Cloud REST client using native fetch with graceful offline fallback.
 */
export class SonarQubeClient {
  private readonly baseUrl: string;
  private readonly projectKey?: string;
  private readonly token?: string;
  private readonly fetchFn: FetchLike;

  constructor(options: SonarQubeClientOptions = {}) {
    this.baseUrl = stripTrailingSlashes(options.baseUrl ?? "https://sonarcloud.io");
    this.projectKey = options.projectKey;
    this.token = options.token;
    this.fetchFn = options.fetchFn ?? fetch;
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

  async fetchFileHotspots(): Promise<SonarHotspotReport> {
    if (!this.projectKey) {
      return { available: false, files: new Map(), errorReason: "SONARQUBE_PROJECT_KEY unset" };
    }

    const encodedProject = encodeURIComponent(this.projectKey);
    const issuesUrl = `${this.baseUrl}/api/issues/search?componentKeys=${encodedProject}&resolved=false&ps=100`;
    const treeUrl = `${this.baseUrl}/api/measures/component_tree?component=${encodedProject}&metricKeys=cognitive_complexity,coverage,ncloc&qualifiers=FIL&ps=100`;

    try {
      const [issuesData, treeData] = await Promise.all([
        this.getJson(issuesUrl, SonarIssuesResponseSchema),
        this.getJson(treeUrl, SonarComponentTreeResponseSchema),
      ]);

      const issueCounts = new Map<string, number>();
      for (const issue of issuesData.issues) {
        const filePath = stripProjectPrefix(issue.component, this.projectKey);
        issueCounts.set(filePath, (issueCounts.get(filePath) ?? 0) + 1);
      }

      const files = new Map<string, FileHotspotMetrics>();
      for (const component of treeData.components) {
        const filePath = component.path
          ? normalizePath(component.path)
          : stripProjectPrefix(component.key, this.projectKey);
        const complexity = parseNumericMeasure(component.measures, "cognitive_complexity") ?? 0;
        const coverage = parseNumericMeasure(component.measures, "coverage");
        const ncloc = parseNumericMeasure(component.measures, "ncloc") ?? 0;
        const issueCount = issueCounts.get(filePath) ?? 0;
        const isHotspot =
          issueCount > 0 || complexity >= 15 || (coverage !== null && coverage < 80);

        files.set(filePath, {
          filePath,
          issueCount,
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
        errorReason: "SONARQUBE_PROJECT_KEY unset",
      };
    }

    const encodedProject = encodeURIComponent(this.projectKey);
    const url = `${this.baseUrl}/api/qualitygates/project_status?projectKey=${encodedProject}`;
    try {
      const data = await this.getJson(url, SonarQualityGateResponseSchema);
      const rawStatus = data.projectStatus.status.toUpperCase();
      const status =
        rawStatus === "OK" || rawStatus === "ERROR" || rawStatus === "WARN"
          ? rawStatus
          : "UNKNOWN";
      return {
        available: true,
        status,
        passed: status === "OK",
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return {
        available: false,
        status: "UNKNOWN",
        passed: false,
        errorReason: reason,
      };
    }
  }
}

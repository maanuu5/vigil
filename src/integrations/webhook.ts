export interface MorningDigestPayload {
  readonly runId: string;
  readonly shiftBranch: string;
  readonly headline: string;
  readonly baselineScore: number;
  readonly finalScore: number;
  readonly killedMutants: number;
  readonly coveredFuzzCrashes: number;
  readonly crashCount: number;
  readonly costLabel: string;
  readonly reportPath: string;
}

export interface WebhookConfig {
  readonly discordWebhookUrl?: string;
  readonly slackWebhookUrl?: string;
  readonly fetchFn?: typeof fetch;
}

export interface WebhookDeliveryResult {
  readonly sent: boolean;
  readonly targets: readonly ("discord" | "slack")[];
  readonly failures: readonly string[];
}

/**
 * Formats the concise 5-line morning summary sent to Discord/Slack webhooks.
 */
export function formatMorningDigestMessage(payload: MorningDigestPayload): string {
  const delta = Math.round((payload.finalScore - payload.baselineScore) * 10) / 10;
  const sign = delta >= 0 ? "+" : "";
  return [
    `**Vigil Morning Edition** (${payload.runId})`,
    payload.headline,
    `Mutation Score: ${payload.baselineScore.toFixed(1)}% -> ${payload.finalScore.toFixed(1)}% (${sign}${delta.toFixed(1)}%) | Killed: ${payload.killedMutants} | Fuzz Regressions: ${payload.coveredFuzzCrashes}`,
    `Crash Recoveries: ${payload.crashCount} | Cost: ${payload.costLabel} | Branch: \`${payload.shiftBranch}\``,
    `Report: \`${payload.reportPath}\``,
  ].join("\n");
}

async function postJsonWebhook(
  fetchFn: typeof fetch,
  url: string,
  body: Record<string, string>,
): Promise<string | undefined> {
  try {
    const response = await fetchFn(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      return `HTTP ${response.status} ${response.statusText}`.trim();
    }
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/**
 * Sends optional Discord and/or Slack morning digests via native fetch.
 * Silently skips when no webhook URLs are configured.
 */
export async function sendMorningDigestWebhooks(
  payload: MorningDigestPayload,
  config: WebhookConfig,
): Promise<WebhookDeliveryResult> {
  const fetchFn = config.fetchFn ?? fetch;
  const message = formatMorningDigestMessage(payload);
  const targets: ("discord" | "slack")[] = [];
  const failures: string[] = [];

  if (config.discordWebhookUrl) {
    const err = await postJsonWebhook(fetchFn, config.discordWebhookUrl, { content: message });
    if (err) {
      failures.push(`discord: ${err}`);
    } else {
      targets.push("discord");
    }
  }

  if (config.slackWebhookUrl) {
    const err = await postJsonWebhook(fetchFn, config.slackWebhookUrl, { text: message });
    if (err) {
      failures.push(`slack: ${err}`);
    } else {
      targets.push("slack");
    }
  }

  return {
    sent: targets.length > 0,
    targets,
    failures,
  };
}

export interface CronSchedule {
  readonly minutes: ReadonlySet<number>;
  readonly hours: ReadonlySet<number>;
  readonly daysOfMonth: ReadonlySet<number>;
  readonly months: ReadonlySet<number>;
  readonly daysOfWeek: ReadonlySet<number>;
}

interface FieldBounds {
  readonly min: number;
  readonly max: number;
  readonly allowSevenAsZero?: boolean;
}

const CRON_BOUNDS: readonly FieldBounds[] = [
  { min: 0, max: 59 },
  { min: 0, max: 23 },
  { min: 1, max: 31 },
  { min: 1, max: 12 },
  { min: 0, max: 7, allowSevenAsZero: true },
];

const CRON_MACROS: Record<string, string> = {
  "@hourly": "0 * * * *",
  "@daily": "0 0 * * *",
  "@weekly": "0 0 * * 0",
  "@monthly": "0 0 1 * *",
  "@yearly": "0 0 1 1 *",
};

function parseNumberStrict(token: string, bounds: FieldBounds): number {
  if (!/^\d+$/.test(token)) {
    throw new Error(`Invalid cron token: ${token}`);
  }
  const value = Number.parseInt(token, 10);
  if (value < bounds.min || value > bounds.max) {
    throw new RangeError(`Cron value ${value} out of range [${bounds.min}, ${bounds.max}]`);
  }
  return bounds.allowSevenAsZero && value === 7 ? 0 : value;
}

function expandRange(
  rangePart: string,
  step: number,
  bounds: FieldBounds,
  target: Set<number>,
): void {
  if (rangePart === "*") {
    for (let v = bounds.min; v <= bounds.max; v += step) {
      target.add(bounds.allowSevenAsZero && v === 7 ? 0 : v);
    }
    return;
  }

  if (!rangePart.includes("-")) {
    const single = parseNumberStrict(rangePart, bounds);
    if (step === 1) {
      target.add(single);
      return;
    }
    for (let v = single; v <= bounds.max; v += step) {
      target.add(bounds.allowSevenAsZero && v === 7 ? 0 : v);
    }
    return;
  }

  const pieces = rangePart.split("-");
  if (pieces.length !== 2) {
    throw new Error(`Malformed cron range: ${rangePart}`);
  }
  const start = parseNumberStrict(pieces[0] ?? "", bounds);
  const end = parseNumberStrict(pieces[1] ?? "", bounds);
  if (start > end) {
    throw new RangeError(`Cron range start ${start} exceeds end ${end}`);
  }
  for (let v = start; v <= end; v += step) {
    target.add(bounds.allowSevenAsZero && v === 7 ? 0 : v);
  }
}

export function parseCronField(field: string, bounds: FieldBounds): Set<number> {
  const trimmed = field.trim();
  if (trimmed.length === 0) {
    throw new Error("Empty cron field");
  }
  const result = new Set<number>();
  const segments = trimmed.split(",");

  for (const segment of segments) {
    const slashParts = segment.split("/");
    if (slashParts.length > 2) {
      throw new Error(`Invalid cron step syntax: ${segment}`);
    }
    const rangePart = slashParts[0] ?? "";
    let step = 1;
    if (slashParts.length === 2) {
      step = Number.parseInt(slashParts[1] ?? "", 10);
      if (!Number.isInteger(step) || step <= 0) {
        throw new RangeError(`Cron step must be a positive integer, got: ${slashParts[1]}`);
      }
    }
    expandRange(rangePart, step, bounds, result);
  }

  if (result.size === 0) {
    throw new Error(`Cron field matched no values: ${field}`);
  }
  return result;
}

export function parseCronExpression(expression: string): CronSchedule {
  const normalized = expression.trim();
  const expanded = CRON_MACROS[normalized] ?? normalized;
  const parts = expanded.split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(`Expected 5 cron fields, got ${parts.length}`);
  }

  return {
    minutes: parseCronField(parts[0] ?? "", CRON_BOUNDS[0]!),
    hours: parseCronField(parts[1] ?? "", CRON_BOUNDS[1]!),
    daysOfMonth: parseCronField(parts[2] ?? "", CRON_BOUNDS[2]!),
    months: parseCronField(parts[3] ?? "", CRON_BOUNDS[3]!),
    daysOfWeek: parseCronField(parts[4] ?? "", CRON_BOUNDS[4]!),
  };
}

export function matchesCron(schedule: CronSchedule, date: Date): boolean {
  const minute = date.getUTCMinutes();
  const hour = date.getUTCHours();
  const dom = date.getUTCDate();
  const month = date.getUTCMonth() + 1;
  const dow = date.getUTCDay();

  return (
    schedule.minutes.has(minute) &&
    schedule.hours.has(hour) &&
    schedule.daysOfMonth.has(dom) &&
    schedule.months.has(month) &&
    schedule.daysOfWeek.has(dow)
  );
}

export function nextCronMatch(
  expression: string,
  fromDate: Date,
  maxSearchMinutes = 525_600,
): Date | null {
  if (!Number.isFinite(fromDate.getTime())) {
    throw new RangeError("Invalid start date");
  }
  const schedule = parseCronExpression(expression);
  const cursorMs = Math.floor(fromDate.getTime() / 60_000) * 60_000 + 60_000;

  for (let i = 0; i < maxSearchMinutes; i += 1) {
    const candidate = new Date(cursorMs + i * 60_000);
    if (matchesCron(schedule, candidate)) {
      return candidate;
    }
  }
  return null;
}

export function describeCronDensity(expression: string): "frequent" | "hourly" | "daily" | "sparse" {
  const schedule = parseCronExpression(expression);
  const dailyHits = schedule.minutes.size * schedule.hours.size;
  if (dailyHits >= 96) {
    return "frequent";
  }
  if (dailyHits >= 24) {
    return "hourly";
  }
  if (schedule.daysOfMonth.size === 31 && schedule.daysOfWeek.size === 7) {
    return "daily";
  }
  return "sparse";
}

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Escapes HTML special characters to prevent XSS when interpolating dynamic
 * code snippets, file paths, or error output into the broadsheet template.
 */
export function escapeHtml(value: string): string {
  return value.replaceAll(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

/**
 * Serializes JSON safely for embedding inside `<script type="application/json">`.
 */
export function escapeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

function skipAnsiSequence(value: string, escIndex: number): number {
  let j = escIndex + 1;
  if (value[j] === "[") {
    j += 1;
    while (j < value.length) {
      const code = value.charCodeAt(j);
      j += 1;
      if (code >= 0x40 && code <= 0x7e) {
        break;
      }
    }
    return j;
  }
  return Math.min(value.length, escIndex + 2);
}

/**
 * Linear-time ANSI/VT100 escape sequence stripper (zero regex backtracking).
 */
export function stripAnsiCodes(value: string): string {
  let out = "";
  let i = 0;
  while (i < value.length) {
    if (value.charCodeAt(i) === 0x1b) {
      i = skipAnsiSequence(value, i);
      continue;
    }
    out += value[i] ?? "";
    i += 1;
  }
  return out;
}

/**
 * Condenses noisy raw CLI/Vitest/TSC failure output into a concise human-readable line.
 */
export function summarizeFailureReason(raw: string): string {
  const clean = stripAnsiCodes(raw)
    .replaceAll("\r", "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("⎯") && !line.startsWith("Command failed:"));

  if (clean.length === 0) {
    return "Verification failed without output.";
  }
  const joined = clean.slice(0, 3).join(" · ");
  return joined.length <= 240 ? joined : `${joined.slice(0, 237)}...`;
}

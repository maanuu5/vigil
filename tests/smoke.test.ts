import { describe, expect, it } from "vitest";
import {
  AgentWorkflowRunner,
  CommandSubagentRunner,
  LocalSandbox,
  SqliteMemoryStore,
  createShellSubagentProfile,
  defineWorkflow,
} from "@future-agi/omega-core";
import { createOmega } from "@future-agi/omega-sdk";
import { getCliVersion } from "../src/cli.js";

describe("Phase 0 smoke checks", () => {
  it("resolves verified Omega exports and CLI version", () => {
    expect(getCliVersion()).toBe("0.1.0");
    expect(typeof CommandSubagentRunner).toBe("function");
    expect(typeof createShellSubagentProfile).toBe("function");
    expect(typeof LocalSandbox).toBe("function");
    expect(typeof defineWorkflow).toBe("function");
    expect(typeof AgentWorkflowRunner).toBe("function");
    expect(typeof SqliteMemoryStore.open).toBe("function");
    expect(typeof createOmega).toBe("function");

    const app = createOmega();
    expect(typeof app.runJson).toBe("function");
  });
});

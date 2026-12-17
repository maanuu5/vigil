import fs from "node:fs";
import path from "node:path";
import { SqliteMemoryStore } from "@future-agi/omega-core";

export interface FailureLessonInput {
  readonly runId: string;
  readonly itemId: string;
  readonly filePath: string;
  readonly mutatorName: string;
  readonly attemptNumber: number;
  readonly reason: string;
}

export interface RecallLessonsInput {
  readonly runId: string;
  readonly filePath: string;
  readonly mutatorName: string;
  readonly limit?: number;
}

/**
 * Wraps Omega's SqliteMemoryStore to persist and recall episodic lessons
 * from failed Tirion test-authoring attempts across retries and module items.
 */
export class VigilLessonMemory {
  private readonly store: SqliteMemoryStore;

  private constructor(store: SqliteMemoryStore) {
    this.store = store;
  }

  static async open(databasePath: string): Promise<VigilLessonMemory> {
    if (databasePath !== ":memory:") {
      fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    }
    const store = await SqliteMemoryStore.open(databasePath, { lexical: true });
    return new VigilLessonMemory(store);
  }

  async recordFailureLesson(input: FailureLessonInput): Promise<void> {
    const content = [
      `Item ${input.itemId} (${input.filePath} / ${input.mutatorName})`,
      `failed attempt #${input.attemptNumber}: ${input.reason}`,
    ].join(" ");

    await this.store.put({
      kind: "episodic",
      scope: "workspace",
      workspaceId: input.runId,
      content,
      tags: ["vigil-failure", input.filePath, input.mutatorName],
      importance: 0.85,
      metadata: {
        itemId: input.itemId,
        filePath: input.filePath,
        mutatorName: input.mutatorName,
        attemptNumber: input.attemptNumber,
      },
    });
  }

  async recallLessons(input: RecallLessonsInput): Promise<string[]> {
    const results = await this.store.search({
      text: `${input.filePath} ${input.mutatorName}`,
      scopes: ["workspace"],
      kinds: ["episodic"],
      workspaceId: input.runId,
      limit: input.limit ?? 3,
    });
    return results.map((hit) => hit.record.content);
  }

  close(): void {
    this.store.close();
  }
}

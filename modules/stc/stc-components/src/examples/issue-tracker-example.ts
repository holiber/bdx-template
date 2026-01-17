/**
 * Example of simple app built with STC components.
 */

import { z } from "zod";
import { module, procedure, type ModuleCtx, type RootCtx } from "../workbench";

export const issueTracker = module((ctx: ModuleCtx) => {
  let counter = 0;

  ctx.events.sub("tick", () => {
    counter += 1;
  });

  ctx.events.sub("modules.activate:done", (rootCtx: unknown) => {
    // Can access activated modules via rootCtx.modules.*
    // NOTE: Avoid calling non-core modules directly; this API is for extensions and debugging.
    (rootCtx as RootCtx).modules.issueTracker?.generateId?.();
  });

  let lastGeneratedId: string | undefined;

  return {
    // Internal methods available to other modules via ctx.modules.issueTracker.*
    generateId() {
      // ctx.utils is a shortcut for ctx.core.utils
      lastGeneratedId = ctx.utils.id("issue");
      return lastGeneratedId;
    },

    // Another internal method that uses core modules via ctx.core.*
    async listMyTasks() {
      return (await ctx.core.taskManager?.list({ taskType: "issue-tracker" })) ?? [];
    },

    // Public external API methods
    api: {
      getTasks: procedure
        .meta({
          title: "Fetch tasks from issue tracker",
        })
        .input(
          z.object({
              q: z.string().optional(),
          }).optional()
        )
        .output(
          z.array(
            z.object({
              id: z.string(),
              title: z.string(),
            })
          )
        )
        .query<{ q?: string } | undefined, Array<{ id: string; title: string }>>(async ({ input }) => {
          return [
            {
              id: String(counter),
              title: input?.q ?? "Task",
            },
          ];
        }),

      ping: procedure
        .meta({
          description: "Ping endpoint (no output schema, like tRPC)",
        })
        .query(async () => {
          return { ok: true, ts: Date.now() };
        }),
    },
  };
});

/**
 * Create a fresh activated app instance.
 *
 * NOTE: this example is intentionally import-safe (no side effects) so it can be used in unit tests.
 */
export function createExampleApp() {
  return module((ctx: ModuleCtx) => ({
  api: {
      appMethod2: procedure
      .meta({
          description: "Returns the answer to life, the universe, and everything",
      })
      .output(z.number().int())
      .query(async () => 42),

    issueTracker,
  },
})).activate();
}


/**
 * Example of simple app built with STC components.
 */

import { z } from "zod";
import { module, procedure, type ModuleCtx } from "../workbench";

export const issueTracker = module((ctx: ModuleCtx) => {
  let counter = 0;

  ctx.events.sub("tick", () => {
    counter += 1;
  });

  return {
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


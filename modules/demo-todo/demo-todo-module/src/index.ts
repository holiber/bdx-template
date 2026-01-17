import { module, procedure, type ModuleCtx } from "@bdx/stc-components";
import { z } from "zod";

const TASK_TYPE = "demo-todo" as const;

const ProjectSchema = z.object({
  id: z.string(),
  title: z.string(),
  tags: z.array(z.string()).optional(),
});
type Project = z.infer<typeof ProjectSchema>;

const CreateProjectInputSchema = z.object({
  title: z.string().min(1),
  tags: z.array(z.string()).optional(),
});
type CreateProjectInput = z.infer<typeof CreateProjectInputSchema>;

const ListProjectsInputSchema = z
  .object({
    text: z.string().optional(),
    tagsAny: z.array(z.string()).optional(),
  })
  .optional();
type ListProjectsInput = z.infer<typeof ListProjectsInputSchema>;

const UpdateProjectInputSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).optional(),
  tags: z.array(z.string()).optional(),
});
type UpdateProjectInput = z.infer<typeof UpdateProjectInputSchema>;

const RemoveProjectInputSchema = z.object({ id: z.string().min(1) });
type RemoveProjectInput = z.infer<typeof RemoveProjectInputSchema>;

const SetActiveProjectInputSchema = z.object({ id: z.string().optional() });
type SetActiveProjectInput = z.infer<typeof SetActiveProjectInputSchema>;

const TodoStatusSchema = z.object({
  statusCode: z.string(),
  statusTitle: z.string(),
  priority: z.number(),
});

const TodoSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  taskType: z.literal(TASK_TYPE),
  title: z.string(),
  tags: z.array(z.string()).optional(),
  lane: z.string().optional(),
  persistent: z.boolean().optional(),
  meta: z.unknown().optional(),
  status: TodoStatusSchema.optional(),
});
type Todo = z.infer<typeof TodoSchema>;

const CreateTodoInputSchema = z.object({
  projectId: z.string().optional(),
  title: z.string().min(1),
  tags: z.array(z.string()).optional(),
  lane: z.string().optional(),
  persistent: z.boolean().optional(),
  meta: z.unknown().optional(),
});
type CreateTodoInput = z.infer<typeof CreateTodoInputSchema>;

const ListTodosInputSchema = z
  .object({
    projectId: z.string().optional(),
    text: z.string().optional(),
    statusCode: z.string().optional(),
    tagsAny: z.array(z.string()).optional(),
    lane: z.string().optional(),
    persistent: z.boolean().optional(),
  })
  .optional();
type ListTodosInput = z.infer<typeof ListTodosInputSchema>;

const UpdateTodoInputSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).optional(),
  tags: z.array(z.string()).optional(),
  meta: z.unknown().optional(),
  priority: z.number().int().optional(),
});
type UpdateTodoInput = z.infer<typeof UpdateTodoInputSchema>;

const RemoveTodoInputSchema = z.object({ id: z.string().min(1) });
type RemoveTodoInput = z.infer<typeof RemoveTodoInputSchema>;

const QueueTodoInputSchema = z.object({ id: z.string().min(1) });
type QueueTodoInput = z.infer<typeof QueueTodoInputSchema>;

const CancelTodoInputSchema = z.object({ id: z.string().min(1), reason: z.string().optional() });
type CancelTodoInput = z.infer<typeof CancelTodoInputSchema>;

function assertCore(ctx: ModuleCtx) {
  if (!ctx.core.projectManager) throw new Error("demo-todo: core.projectManager is not available");
  if (!ctx.core.taskManager) throw new Error("demo-todo: core.taskManager is not available");
}

function toProject(p: any): Project {
  return ProjectSchema.parse({
    id: String(p?.id ?? ""),
    title: String(p?.title ?? ""),
    tags: Array.isArray(p?.tags) ? p.tags.map(String) : undefined,
  });
}

async function toTodo(ctx: ModuleCtx, t: any): Promise<Todo> {
  const tm: any = ctx.core.taskManager;
  const status = (await tm?.getStatus?.(t.id)) as any | undefined;
  return TodoSchema.parse({
    id: String(t?.id ?? ""),
    projectId: String(t?.projectId ?? ""),
    taskType: TASK_TYPE,
    title: String(t?.title ?? ""),
    tags: Array.isArray(t?.tags) ? t.tags.map(String) : undefined,
    lane: t?.lane !== undefined ? String(t.lane) : undefined,
    persistent: t?.persistent !== undefined ? Boolean(t.persistent) : undefined,
    meta: t?.meta,
    status:
      status && typeof status === "object"
        ? {
            statusCode: String(status.statusCode ?? ""),
            statusTitle: String(status.statusTitle ?? ""),
            priority: Number(status.priority ?? 0),
          }
        : undefined,
  });
}

export const demoTodoApp = module((ctx: ModuleCtx) => {
  assertCore(ctx);

  const pm: any = ctx.core.projectManager;
  const tm: any = ctx.core.taskManager;

  // Keep a local view of active project for convenient defaults (do not depend on manager internals).
  let activeProjectId: string | undefined = undefined;

  const getActiveProjectId = async (): Promise<string | undefined> => {
    if (activeProjectId !== undefined) return activeProjectId;
    // Best-effort sync from implementation if present (e.g. InMemoryProjectManager).
    const maybe = (pm as any)?.activeProjectId;
    if (typeof maybe === "string") {
      activeProjectId = maybe;
      return maybe;
    }
    return undefined;
  };

  return {
    api: {
      demoTodo: {
        /* =========================
         * Projects
         * ========================= */
        createProject: procedure
          .meta({ title: "Create a project" })
          .input(CreateProjectInputSchema)
          .output(ProjectSchema)
          .mutate(async (args: { input: CreateProjectInput; ctx: ModuleCtx }) => {
            const { input } = args;
            const created = await pm.create({ title: input.title, tags: input.tags });
            // Align local state with manager behavior (first user project becomes active by default).
            activeProjectId = (pm as any)?.activeProjectId ?? activeProjectId;
            return toProject(created);
          }),

        listProjects: procedure
          .meta({ title: "List projects" })
          .input(ListProjectsInputSchema)
          .output(z.array(ProjectSchema))
          .query(async (args: { input: ListProjectsInput; ctx: ModuleCtx }) => {
            const { input } = args;
            const items = await pm.list({
              text: input?.text,
              tagsAny: input?.tagsAny,
            });
            return items.map(toProject);
          }),

        updateProject: procedure
          .meta({ title: "Update a project" })
          .input(UpdateProjectInputSchema)
          .output(ProjectSchema)
          .mutate(async (args: { input: UpdateProjectInput; ctx: ModuleCtx }) => {
            const { input } = args;
            const updated = await pm.update(input.id, { title: input.title, tags: input.tags });
            return toProject(updated);
          }),

        removeProject: procedure
          .meta({ title: "Remove a project (also removes its demo-todo todos)" })
          .input(RemoveProjectInputSchema)
          .mutate(async (args: { input: RemoveProjectInput; ctx: ModuleCtx }) => {
            const { input } = args;
            // Remove todos in this project for this module (best-effort).
            const todos = (await tm.list({ projectId: input.id, taskType: TASK_TYPE })) as any[];
            for (const t of todos) await tm.remove(t.id);

            await pm.remove(input.id);

            const cur = await getActiveProjectId();
            if (cur === input.id) activeProjectId = undefined;
            return undefined;
          }),

        setActiveProject: procedure
          .meta({ title: "Set active project" })
          .input(SetActiveProjectInputSchema)
          .mutate(async (args: { input: SetActiveProjectInput; ctx: ModuleCtx }) => {
            const { input } = args;
            await pm.setActiveProject(input.id);
            activeProjectId = input.id;
            return undefined;
          }),

        getActiveProject: procedure
          .meta({ title: "Get active project" })
          .output(z.object({ id: z.string().optional() }))
          .query(async () => {
            return { id: await getActiveProjectId() };
          }),

        /* =========================
         * Todos
         * ========================= */
        createTodo: procedure
          .meta({ title: "Create a todo" })
          .input(CreateTodoInputSchema)
          .output(TodoSchema)
          .mutate(async (args: { input: CreateTodoInput; ctx: ModuleCtx }) => {
            const { input } = args;
            const projectId = input.projectId ?? (await getActiveProjectId());
            const created = await tm.create({
              taskType: TASK_TYPE,
              title: input.title,
              projectId,
              tags: input.tags,
              lane: input.lane,
              persistent: input.persistent,
              meta: input.meta,
            });
            return await toTodo(ctx, created);
          }),

        listTodos: procedure
          .meta({ title: "List todos" })
          .input(ListTodosInputSchema)
          .output(z.array(TodoSchema))
          .query(async (args: { input: ListTodosInput; ctx: ModuleCtx }) => {
            const { input } = args;
            const items = (await tm.list({
              taskType: TASK_TYPE,
              projectId: input?.projectId,
              text: input?.text,
              statusCode: input?.statusCode,
              tagsAny: input?.tagsAny,
              lane: input?.lane,
              persistent: input?.persistent,
            })) as any[];

            const out: Todo[] = [];
            for (const t of items) out.push(await toTodo(ctx, t));
            return out;
          }),

        updateTodo: procedure
          .meta({ title: "Update a todo" })
          .input(UpdateTodoInputSchema)
          .output(TodoSchema)
          .mutate(async (args: { input: UpdateTodoInput; ctx: ModuleCtx }) => {
            const { input } = args;
            const updated = await tm.update(input.id, {
              title: input.title,
              tags: input.tags,
              meta: input.meta,
              priority: input.priority,
            });
            return await toTodo(ctx, updated);
          }),

        removeTodo: procedure
          .meta({ title: "Remove a todo" })
          .input(RemoveTodoInputSchema)
          .mutate(async (args: { input: RemoveTodoInput; ctx: ModuleCtx }) => {
            const { input } = args;
            await tm.remove(input.id);
            return undefined;
          }),

        queueTodo: procedure
          .meta({ title: "Queue a todo (marks status=queued)" })
          .input(QueueTodoInputSchema)
          .mutate(async (args: { input: QueueTodoInput; ctx: ModuleCtx }) => {
            const { input } = args;
            await tm.queue(input.id);
            return undefined;
          }),

        cancelTodo: procedure
          .meta({ title: "Cancel a todo (marks status=canceled)" })
          .input(CancelTodoInputSchema)
          .mutate(async (args: { input: CancelTodoInput; ctx: ModuleCtx }) => {
            const { input } = args;
            await tm.cancel(input.id, input.reason);
            return undefined;
          }),
      },
    },
  };
});

export default demoTodoApp;

/**
 * Create a fresh activated app instance.
 *
 * NOTE: intentionally import-safe (no side effects) so it can be used in unit tests and uni-cli.
 */
export function createApp() {
  return demoTodoApp.activate();
}


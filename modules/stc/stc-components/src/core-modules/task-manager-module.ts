import type { STC } from "@bdx/stc-types";

import { ChannelFactory } from "../channel.js";
import { CollectionFactory } from "../collection.js";
import type { CoreModule, RootLike } from "./types.js";

type TaskId = STC.TaskManager.TaskId;
type TaskDescriptor = STC.TaskManager.TaskDescriptor;
type CreateTaskInput = STC.TaskManager.CreateTaskInput;
type UpdateTaskInput = STC.TaskManager.UpdateTaskInput;
type TaskQuery = STC.TaskManager.TaskQuery;
type TaskStatus = STC.TaskManager.TaskStatus;
type TaskStatusCode = STC.TaskManager.TaskStatusCode;
type TaskManagerEvent = STC.TaskManager.TaskManagerEvent;
type TaskSchedule = STC.TaskManager.TaskSchedule;
type TaskLimits = STC.TaskManager.TaskLimits;

function mkId(root: RootLike, prefix: string): string {
  return root.runtime?.id(prefix) ?? `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}

function limitToNumber(x: any): number | undefined {
  if (typeof x === "number") return x;
  if (x && typeof x === "object" && typeof x.value === "number") return x.value;
  return undefined;
}

function defaultStatus(priority: number): TaskStatus {
  return {
    statusCode: "not-queued",
    statusTitle: "Not queued",
    priority
  };
}

export class InMemoryTaskManager implements STC.TaskManager.TaskManager {
  public readonly projectId?: STC.TaskManager.ProjectId;
  public readonly limits: TaskLimits;

  public readonly tasks: STC.Collection.StatefulCollection<TaskDescriptor>;
  public readonly events: STC.Channel.Channel<TaskManagerEvent>;

  private readonly root: RootLike;
  private readonly statusById = new Map<TaskId, TaskStatus>();
  private readonly scheduleById = new Map<TaskId, TaskSchedule>();

  public constructor(root: RootLike, init?: { projectId?: string; limits?: TaskLimits }) {
    this.root = root;
    this.projectId = init?.projectId;

    const maxQueuedTasks = limitToNumber((root.config.limits as any)?.queue?.maxQueuedTasks);

    this.limits = {
      maxQueuedTasks,
      ...init?.limits
    };

    this.tasks = new CollectionFactory().create<TaskDescriptor, TaskId>({
      name: "tasks",
      keyField: "id",
      limits: { maxItems: (root.config.limits as any)?.collection?.maxItems }
    }) as STC.Collection.StatefulCollection<TaskDescriptor>;

    this.events = new ChannelFactory().create<TaskManagerEvent>({
      id: "task-manager.events",
      caps: { canRead: true, canWrite: true }
    });
  }

  public async create(input: CreateTaskInput): Promise<TaskDescriptor> {
    const id = mkId(this.root, "task");
    const priority = input.priority ?? 128;
    const rec: TaskDescriptor = {
      id,
      taskType: input.taskType,
      title: input.title,
      projectId: input.projectId ?? this.projectId,
      tags: input.tags,
      lane: input.lane,
      persistent: input.persistent,
      meta: input.meta
    };

    this.tasks.upsert(rec);
    this.statusById.set(id, defaultStatus(priority));

    this.events.send({ type: "task.created", task: rec, atMs: this.root.runtime?.now() });
    this.events.send({ type: "task.status", taskId: id, status: await this.getStatus(id), atMs: this.root.runtime?.now() });
    return rec;
  }

  public async update(id: TaskId, patch: UpdateTaskInput): Promise<TaskDescriptor> {
    const prev = this.tasks.get(id);
    if (!prev) throw new Error(`Task not found: ${id}`);
    const next: TaskDescriptor = {
      ...prev,
      title: patch.title ?? prev.title,
      tags: patch.tags ?? prev.tags,
      meta: patch.meta ?? prev.meta
    };
    this.tasks.upsert(next, id);

    const prevStatus = await this.getStatus(id);
    const priority = patch.priority ?? prevStatus.priority;
    this.statusById.set(id, { ...prevStatus, priority });

    this.events.send({ type: "task.updated", task: next, atMs: this.root.runtime?.now() });
    this.events.send({ type: "task.status", taskId: id, status: await this.getStatus(id), atMs: this.root.runtime?.now() });
    return next;
  }

  public async get(id: TaskId): Promise<TaskDescriptor | undefined> {
    return this.tasks.get(id);
  }

  public async list(query?: TaskQuery): Promise<TaskDescriptor[]> {
    let items = this.tasks.list();
    if (query?.projectId) items = items.filter((t) => t.projectId === query.projectId);
    if (query?.taskType) items = items.filter((t) => t.taskType === query.taskType);
    if (query?.lane) items = items.filter((t) => t.lane === query.lane);
    if (query?.persistent !== undefined) items = items.filter((t) => Boolean(t.persistent) === query.persistent);
    if (query?.tagsAny?.length) {
      const set = new Set(query.tagsAny);
      items = items.filter((t) => (t.tags ?? []).some((tag) => set.has(tag)));
    }
    if (query?.text) {
      const q = query.text.trim().toLowerCase();
      items = items.filter((t) => t.title.toLowerCase().includes(q) || t.taskType.toLowerCase().includes(q));
    }
    if (query?.statusCode) {
      const wanted = query.statusCode;
      items = items.filter((t) => (this.statusById.get(t.id)?.statusCode ?? "not-queued") === wanted);
    }
    return items;
  }

  public async remove(id: TaskId): Promise<void> {
    this.tasks.delete(id);
    this.statusById.delete(id);
    this.scheduleById.delete(id);
  }

  public async getStatus(taskId: TaskId): Promise<TaskStatus> {
    const st = this.statusById.get(taskId);
    return (
      st ?? {
        statusCode: "not-queued",
        statusTitle: "Not queued",
        priority: 128
      }
    );
  }

  private async setStatus(taskId: TaskId, statusCode: TaskStatusCode, title: string, extra?: Partial<TaskStatus>) {
    const prev = await this.getStatus(taskId);
    const next: TaskStatus = {
      ...prev,
      ...extra,
      statusCode,
      statusTitle: title
    };
    this.statusById.set(taskId, next);
    this.events.send({ type: "task.status", taskId, status: next, atMs: this.root.runtime?.now() });
  }

  private queuedCount(): number {
    let n = 0;
    for (const st of this.statusById.values()) if (st.statusCode === "queued") n += 1;
    return n;
  }

  public async queue(task: CreateTaskInput | TaskId): Promise<void> {
    const id: TaskId =
      typeof task === "string"
        ? task
        : (await this.create(task)).id;

    const exists = this.tasks.has(id);
    if (!exists) throw new Error(`Task not found: ${id}`);

    const maxQueued = this.limits.maxQueuedTasks;
    if (maxQueued !== undefined && this.queuedCount() + 1 > maxQueued) {
      this.events.send({
        type: "limits.violation",
        code: "TASKS.MAX_QUEUED",
        title: `Too many queued tasks (maxQueuedTasks=${maxQueued})`,
        atMs: this.root.runtime?.now()
      });
      throw new Error(`TaskManager limit exceeded: maxQueuedTasks=${maxQueued}`);
    }

    await this.setStatus(id, "queued", "Queued");
    this.events.send({ type: "task.queued", taskId: id, atMs: this.root.runtime?.now() });
  }

  public async cancel(taskId: TaskId, reason?: string): Promise<void> {
    const exists = this.tasks.has(taskId);
    if (!exists) throw new Error(`Task not found: ${taskId}`);

    this.scheduleById.delete(taskId);
    await this.setStatus(taskId, "canceled", "Canceled");
    this.events.send({ type: "task.canceled", taskId, reason, atMs: this.root.runtime?.now() });
  }

  public async schedule(taskId: TaskId, schedule: TaskSchedule): Promise<void> {
    const exists = this.tasks.has(taskId);
    if (!exists) throw new Error(`Task not found: ${taskId}`);
    this.scheduleById.set(taskId, schedule);
    await this.setStatus(taskId, "scheduled", "Scheduled");
    this.events.send({ type: "task.scheduled", taskId, schedule, atMs: this.root.runtime?.now() });
  }

  public async unschedule(taskId: TaskId): Promise<void> {
    const exists = this.tasks.has(taskId);
    if (!exists) throw new Error(`Task not found: ${taskId}`);
    this.scheduleById.delete(taskId);
    await this.setStatus(taskId, "not-queued", "Not queued");
  }
}

export const taskManagerModule: CoreModule = {
  name: "task-manager-module",
  apply(root: RootLike) {
    if (root.taskManager) return;
    root.taskManager = new InMemoryTaskManager(root);
  }
};


/* eslint-disable @typescript-eslint/no-unused-vars */

/**
 * STCjs Task Manager API.
 *
 * Provides task creation, scheduling, queuing, and status tracking with a single shared events
 * Channel for all tasks. Tasks are stored in a flat StatefulCollection, can be grouped by
 * projectId, and may be long-running (persistent) background tasks.
 */

export declare namespace STC {
  export namespace TaskManager {
    export type TaskId = string;
    export type ProjectId = string;

    export type TaskStatusCode =
      | "not-queued"
      | "scheduled"
      | "queued"
      | "working"
      | "completed"
      | "failed"
      | "canceled";

    export interface TaskError {
      code?: string;
      title?: string;
      message?: string;
      details?: Record<string, unknown>;
    }

    export interface TaskStatus {
      statusCode: TaskStatusCode;
      statusTitle: string;

      /** 0..1 */
      progress?: number;

      progressStepCode?: string;
      progressStepTitle?: string;

      /** 0..255, default 128 */
      priority: number;

      error?: TaskError;
    }

    export const TaskPriority: {
      readonly LOW: 64;
      readonly NORMAL: 128;
      readonly HIGH: 192;
      readonly IMMEDIATELY: 255;
    };

    export type TaskPriorityValue = (typeof TaskPriority)[keyof typeof TaskPriority];

    /**
     * Task lane controls batching cadence for queued work.
     * If lane is undefined, the task is treated as immediate (no batching delay).
     */
    export type TaskLane = string;

    export const DefaultTaskLanes: {
      readonly lane100ms: 100;
      readonly lane1s: 1000;
      readonly lane1m: 60000;
      readonly lane5m: 300000;
    };

    export type DefaultTaskLane = (typeof DefaultTaskLanes)[keyof typeof DefaultTaskLanes];

    export interface TaskDescriptor {
      id: TaskId;
      taskType: string;
      title: string;

      /** Optional grouping */
      projectId?: ProjectId;

      /** Optional planning metadata */
      tags?: string[];

      /** Optional batching lane (see TaskLane docs) */
      lane?: TaskLane;

      /**
       * If true, the task is considered long-running (persistent), e.g., a background process.
       * Such tasks may remain in 'working' state for a long time and continuously emit events.
       */
      persistent?: boolean;

      meta?: Record<string, unknown>;
    }

    export type TaskScheduleKind = "once" | "interval" | "cron";

    export interface TaskSchedule {
      kind: TaskScheduleKind;

      /** Required for kind='once' (epoch ms) */
      runAtMs?: number;

      /** Required for kind='interval' */
      everyMs?: number;

      /** Required for kind='cron' (cron expression string) */
      cron?: string;

      /** Optional timezone identifier for cron (e.g. 'Europe/Helsinki') */
      timezone?: string;

      /** If true, schedule survives restarts (implementation-defined) */
      persistent?: boolean;
    }

    export interface TaskLimits {
      /** Max amount of tasks allowed to exist in storage */
      maxTasks?: number;

      /** Max tasks in queued state */
      maxQueuedTasks?: number;

      /** Max tasks in working state */
      maxWorkingTasks?: number;

      /** Max scheduled tasks */
      maxScheduledTasks?: number;
    }

    export type TaskManagerEvent =
      | { type: "task.created"; task: TaskDescriptor; atMs?: number }
      | { type: "task.updated"; task: TaskDescriptor; atMs?: number }
      | { type: "task.status"; taskId: TaskId; status: TaskStatus; atMs?: number }
      | { type: "task.scheduled"; taskId: TaskId; schedule: TaskSchedule; atMs?: number }
      | { type: "task.queued"; taskId: TaskId; atMs?: number }
      | { type: "task.started"; taskId: TaskId; atMs?: number }
      | { type: "task.completed"; taskId: TaskId; atMs?: number }
      | { type: "task.failed"; taskId: TaskId; error?: TaskError; atMs?: number }
      | { type: "task.canceled"; taskId: TaskId; reason?: string; atMs?: number }
      | {
          type: "limits.violation";
          code: string;
          title: string;
          details?: Record<string, unknown>;
          atMs?: number;
        };

    export interface CreateTaskInput {
      taskType: string;
      title: string;
      projectId?: ProjectId;
      tags?: string[];
      lane?: TaskLane;
      persistent?: boolean;
      meta?: Record<string, unknown>;

      /** default TaskPriority.NORMAL */
      priority?: number;
    }

    export interface UpdateTaskInput {
      title?: string;
      tags?: string[];
      meta?: Record<string, unknown>;
      priority?: number;
    }

    export type TaskAuthzAction =
      | "assignSelf"
      | "cancelTask"
      | "createTask"
      | "updateTask"
      | "queueTask"
      | "scheduleTask"
      | "unscheduleTask"
      | "removeTask";

    export interface TaskQuery {
      projectId?: ProjectId;
      taskType?: string;
      statusCode?: TaskStatusCode;
      tagsAny?: string[];
      lane?: TaskLane;
      persistent?: boolean;
      text?: string; // implementation-defined search
    }

    /**
     * Generic CRUD interface used by managers to unify method naming.
     */
    export interface TCRUD<TId, TRec, TCreate, TUpdate, TQuery = unknown> {
      create(input: TCreate): Promise<TRec>;
      update(id: TId, patch: TUpdate): Promise<TRec>;
      get(id: TId): Promise<TRec | undefined>;
      list(query?: TQuery): Promise<TRec[]>;
      remove(id: TId): Promise<void>;
    }

    /**
     * TaskManager public API.
     *
     * Responsibilities:
     * - create tasks and store them in a flat StatefulCollection
     * - queue tasks for execution and manage scheduling
     * - enforce TaskManager limits
     * - provide a single shared events Channel for all task events
     */
    export interface TaskManager
      extends TCRUD<TaskId, TaskDescriptor, CreateTaskInput, UpdateTaskInput, TaskQuery> {
      readonly projectId?: ProjectId;

      /** Manager-level limits (may be derived from app preset) */
      readonly limits: TaskLimits;

      /** Flat storage of all tasks (no hierarchy required) */
      readonly tasks: STC.Collection.StatefulCollection<TaskDescriptor>;

      /** One shared event stream for all task events */
      readonly events: STC.Channel.Channel<TaskManagerEvent>;

      /** Get current task status snapshot */
      getStatus(taskId: TaskId): Promise<TaskStatus>;

      /** Create and queue a task for execution or queue existing task */
      queue(task: CreateTaskInput | TaskId): Promise<void>;

      /** Cancel task (queued/working/scheduled) */
      cancel(taskId: TaskId, reason?: string): Promise<void>;

      /** Attach or replace schedule for a task */
      schedule(taskId: TaskId, schedule: TaskSchedule): Promise<void>;

      /** Remove schedule for a task (if any) */
      unschedule(taskId: TaskId): Promise<void>;

      /** Optional GitHub-style authz helper attached by implementations. */
      authz?: {
        has(userId: STC.UserManager.UserId, action: TaskAuthzAction, taskId: TaskId): Promise<boolean>;
        assert(userId: STC.UserManager.UserId, action: TaskAuthzAction, taskId: TaskId): Promise<void>;
      };
    }
  }
}


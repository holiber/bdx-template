export const USER_ID_SYSTEM = "user.system" as const;
export const USER_ID_DEFAULT = "user.default" as const;
export const USER_ID_ASSISTANT = "user.assistant" as const;

export type UserId = string;

export const SYSTEM_USER_IDS = new Set<UserId>([
  USER_ID_SYSTEM,
  USER_ID_DEFAULT,
  USER_ID_ASSISTANT,
]);

export function isSystemUserId(userId: UserId): boolean {
  return SYSTEM_USER_IDS.has(userId);
}

export const PROJECT_HUB_ID = "proj.projectHub" as const;
export const PROJECT_HUB_TITLE = "ProjectHub" as const;

export type OrgRole = "owner" | "member";
export type TeamRole = "maintainer" | "member";

export type RepoVisibility = "public" | "internal" | "private";
export type RepoPermission = "read" | "triage" | "write" | "maintain" | "admin";

const PERM_RANK: Record<RepoPermission, number> = {
  read: 1,
  triage: 2,
  write: 3,
  maintain: 4,
  admin: 5,
};

export function maxRepoPerm(a: RepoPermission, b: RepoPermission): RepoPermission {
  return PERM_RANK[a] >= PERM_RANK[b] ? a : b;
}

export function repoPermGte(actual: RepoPermission, required: RepoPermission): boolean {
  return PERM_RANK[actual] >= PERM_RANK[required];
}

export class AuthzError extends Error {
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  public constructor(message: string, init?: { code?: string; details?: Record<string, unknown> }) {
    super(message);
    this.name = "AuthzError";
    this.code = init?.code ?? "AUTHZ.DENIED";
    this.details = init?.details;
  }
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

export const DEFAULT_TASK_ACTION_POLICY: Record<TaskAuthzAction, RepoPermission> = {
  assignSelf: "read",
  cancelTask: "triage",
  createTask: "write",
  updateTask: "write",
  queueTask: "write",
  scheduleTask: "write",
  unscheduleTask: "write",
  removeTask: "admin",
};


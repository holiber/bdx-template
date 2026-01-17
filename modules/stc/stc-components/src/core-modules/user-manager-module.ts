import type { STC } from "@bdx/stc-types";

import { coreModuleRef } from "../module-ref.js";
import type { RootLike } from "./types.js";
import {
  AuthzError,
  PROJECT_HUB_ID,
  USER_ID_DEFAULT,
  USER_ID_SYSTEM,
  USER_ID_ASSISTANT,
  isSystemUserId,
  maxRepoPerm,
  type OrgRole,
  type RepoPermission,
  type TeamRole,
  type UserId,
} from "./authz.js";

export type OrgId = string;
export type TeamId = string;
export type ProjectId = string;

export type UserDescriptor = {
  id: UserId;
  title?: string;
  meta?: Record<string, unknown>;
};

export type OrgDescriptor = {
  id: OrgId;
  title: string;
  meta?: Record<string, unknown>;
};

export type TeamDescriptor = {
  id: TeamId;
  orgId: OrgId;
  title: string;
  meta?: Record<string, unknown>;
};

type ProjectLike = { id: ProjectId; orgId?: OrgId };

function assertCanAdminUsers(actorId: UserId) {
  if (actorId === USER_ID_SYSTEM) return;
  if (actorId === USER_ID_DEFAULT) return;
  throw new AuthzError(`User "${actorId}" is not allowed to manage users`, {
    code: "AUTHZ.USER_ADMIN_REQUIRED",
    details: { actorId },
  });
}

function assertCanMutateUserEntity(actorId: UserId, targetUserId: UserId) {
  if (actorId === USER_ID_SYSTEM) return;
  // Global admin can do everything EXCEPT mutating system user entities.
  if (isSystemUserId(targetUserId)) {
    throw new AuthzError(`User "${actorId}" cannot mutate system user "${targetUserId}"`, {
      code: "AUTHZ.SYSTEM_USER_IMMUTABLE",
      details: { actorId, targetUserId },
    });
  }
  if (actorId === USER_ID_DEFAULT) return;
  throw new AuthzError(`User "${actorId}" is not allowed to mutate users`, {
    code: "AUTHZ.USER_ADMIN_REQUIRED",
    details: { actorId, targetUserId },
  });
}

export class InMemoryUserManager implements STC.UserManager.UserManager {
  private readonly root: RootLike;

  private readonly users = new Map<UserId, UserDescriptor>();
  private readonly orgs = new Map<OrgId, OrgDescriptor>();
  private readonly teams = new Map<TeamId, TeamDescriptor>();

  private readonly orgRoles = new Map<OrgId, Map<UserId, OrgRole>>();
  private readonly teamRoles = new Map<TeamId, Map<UserId, TeamRole>>();

  private readonly repoCollaborators = new Map<ProjectId, Map<UserId, RepoPermission>>();
  private readonly repoTeams = new Map<ProjectId, Map<TeamId, RepoPermission>>();

  public constructor(root: RootLike) {
    this.root = root;

    // Built-in users.
    this.users.set(USER_ID_SYSTEM, { id: USER_ID_SYSTEM, title: "System" });
    this.users.set(USER_ID_DEFAULT, { id: USER_ID_DEFAULT, title: "Default" });
    this.users.set(USER_ID_ASSISTANT, { id: USER_ID_ASSISTANT, title: "Assistant" });
  }

  /* =========================
   * Users
   * ========================= */

  public async getUser(userId: UserId): Promise<UserDescriptor | undefined> {
    return this.users.get(userId);
  }

  public async listUsers(): Promise<UserDescriptor[]> {
    return Array.from(this.users.values());
  }

  public async createUser(actorId: UserId, input: UserDescriptor): Promise<UserDescriptor> {
    assertCanMutateUserEntity(actorId, input.id);
    if (this.users.has(input.id)) throw new Error(`User already exists: ${input.id}`);
    this.users.set(input.id, { ...input });
    return this.users.get(input.id)!;
  }

  public async updateUser(actorId: UserId, userId: UserId, patch: Partial<UserDescriptor>): Promise<UserDescriptor> {
    assertCanMutateUserEntity(actorId, userId);
    const prev = this.users.get(userId);
    if (!prev) throw new Error(`User not found: ${userId}`);
    const next: UserDescriptor = { ...prev, ...patch, id: userId };
    this.users.set(userId, next);
    return next;
  }

  public async removeUser(actorId: UserId, userId: UserId): Promise<void> {
    assertCanMutateUserEntity(actorId, userId);
    this.users.delete(userId);
  }

  /* =========================
   * Orgs / Teams
   * ========================= */

  public async createOrg(actorId: UserId, org: OrgDescriptor): Promise<OrgDescriptor> {
    assertCanAdminUsers(actorId);
    if (this.orgs.has(org.id)) throw new Error(`Org already exists: ${org.id}`);
    this.orgs.set(org.id, { ...org });
    return this.orgs.get(org.id)!;
  }

  public async setOrgRole(actorId: UserId, orgId: OrgId, userId: UserId, role: OrgRole): Promise<void> {
    assertCanAdminUsers(actorId);
    const byUser = this.orgRoles.get(orgId) ?? new Map<UserId, OrgRole>();
    byUser.set(userId, role);
    this.orgRoles.set(orgId, byUser);
  }

  public getOrgRole(orgId: OrgId, userId: UserId): OrgRole | undefined {
    return this.orgRoles.get(orgId)?.get(userId);
  }

  public async createTeam(actorId: UserId, team: TeamDescriptor): Promise<TeamDescriptor> {
    assertCanAdminUsers(actorId);
    if (this.teams.has(team.id)) throw new Error(`Team already exists: ${team.id}`);
    this.teams.set(team.id, { ...team });
    return this.teams.get(team.id)!;
  }

  public async setTeamRole(actorId: UserId, teamId: TeamId, userId: UserId, role: TeamRole): Promise<void> {
    assertCanAdminUsers(actorId);
    const byUser = this.teamRoles.get(teamId) ?? new Map<UserId, TeamRole>();
    byUser.set(userId, role);
    this.teamRoles.set(teamId, byUser);
  }

  public hasTeamMember(teamId: TeamId, userId: UserId): boolean {
    return this.teamRoles.get(teamId)?.has(userId) ?? false;
  }

  /* =========================
   * Repo permissions (Projects)
   * ========================= */

  public async setRepoCollaboratorPermission(
    actorId: UserId,
    projectId: ProjectId,
    userId: UserId,
    perm: RepoPermission
  ): Promise<void> {
    assertCanAdminUsers(actorId);
    const byUser = this.repoCollaborators.get(projectId) ?? new Map<UserId, RepoPermission>();
    byUser.set(userId, perm);
    this.repoCollaborators.set(projectId, byUser);
  }

  public async setRepoTeamPermission(
    actorId: UserId,
    projectId: ProjectId,
    teamId: TeamId,
    perm: RepoPermission
  ): Promise<void> {
    assertCanAdminUsers(actorId);
    const byTeam = this.repoTeams.get(projectId) ?? new Map<TeamId, RepoPermission>();
    byTeam.set(teamId, perm);
    this.repoTeams.set(projectId, byTeam);
  }

  public resolveRepoPermission(userId: UserId, project: ProjectLike): RepoPermission | undefined {
    // Superuser bypass.
    if (userId === USER_ID_SYSTEM) return "admin";

    // Global admin.
    if (userId === USER_ID_DEFAULT) return "admin";

    // Special default ProjectHub: everyone has write access.
    if (project.id === PROJECT_HUB_ID) return "write";

    let best: RepoPermission | undefined = undefined;

    // Org ownership -> admin.
    if (project.orgId) {
      const orgRole = this.getOrgRole(project.orgId, userId);
      if (orgRole === "owner") best = best ? maxRepoPerm(best, "admin") : "admin";
    }

    // Direct collaborator permission.
    const direct = this.repoCollaborators.get(project.id)?.get(userId);
    if (direct) best = best ? maxRepoPerm(best, direct) : direct;

    // Team binding permission (if user is in bound team).
    const byTeam = this.repoTeams.get(project.id);
    if (byTeam) {
      for (const [teamId, perm] of byTeam.entries()) {
        if (!this.hasTeamMember(teamId, userId)) continue;
        best = best ? maxRepoPerm(best, perm) : perm;
      }
    }

    return best;
  }
}

export const userManagerModule = coreModuleRef((root) => {
  if (root.core.userManager) return;
  root.core.userManager = new InMemoryUserManager(root as any);
});


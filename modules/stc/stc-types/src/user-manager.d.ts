/* eslint-disable @typescript-eslint/no-unused-vars */

/**
 * STCjs User Manager API.
 *
 * GitHub-style authz primitives:
 * - org roles: owner | member
 * - team roles: maintainer | member
 * - repo permissions: read | triage | write | maintain | admin
 *
 * This is a lightweight in-memory-friendly model intended for wiring authz checks
 * in ProjectManager/TaskManager (Project == Repository).
 */

export declare namespace STC {
  export namespace UserManager {
    export type UserId = string;
    export type OrgId = string;
    export type TeamId = string;
    export type ProjectId = string;

    export type OrgRole = "owner" | "member";
    export type TeamRole = "maintainer" | "member";

    export type RepoVisibility = "public" | "internal" | "private";
    export type RepoPermission = "read" | "triage" | "write" | "maintain" | "admin";

    export interface UserDescriptor {
      id: UserId;
      title?: string;
      meta?: Record<string, unknown>;
    }

    export interface OrgDescriptor {
      id: OrgId;
      title: string;
      meta?: Record<string, unknown>;
    }

    export interface TeamDescriptor {
      id: TeamId;
      orgId: OrgId;
      title: string;
      meta?: Record<string, unknown>;
    }

    export interface ProjectLike {
      id: ProjectId;
      orgId?: OrgId;
    }

    export interface UserManager {
      getUser(userId: UserId): Promise<UserDescriptor | undefined>;
      listUsers(): Promise<UserDescriptor[]>;
      createUser(actorId: UserId, input: UserDescriptor): Promise<UserDescriptor>;
      updateUser(actorId: UserId, userId: UserId, patch: Partial<UserDescriptor>): Promise<UserDescriptor>;
      removeUser(actorId: UserId, userId: UserId): Promise<void>;

      createOrg(actorId: UserId, org: OrgDescriptor): Promise<OrgDescriptor>;
      setOrgRole(actorId: UserId, orgId: OrgId, userId: UserId, role: OrgRole): Promise<void>;
      getOrgRole(orgId: OrgId, userId: UserId): OrgRole | undefined;

      createTeam(actorId: UserId, team: TeamDescriptor): Promise<TeamDescriptor>;
      setTeamRole(actorId: UserId, teamId: TeamId, userId: UserId, role: TeamRole): Promise<void>;
      hasTeamMember(teamId: TeamId, userId: UserId): boolean;

      setRepoCollaboratorPermission(
        actorId: UserId,
        projectId: ProjectId,
        userId: UserId,
        perm: RepoPermission
      ): Promise<void>;

      setRepoTeamPermission(
        actorId: UserId,
        projectId: ProjectId,
        teamId: TeamId,
        perm: RepoPermission
      ): Promise<void>;

      resolveRepoPermission(userId: UserId, project: ProjectLike): RepoPermission | undefined;
    }
  }
}


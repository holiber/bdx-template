import type { STC } from "@bdx/stc-types";

import { InMemoryCollection } from "../collection.js";
import { coreModuleRef } from "../module-ref.js";
import type { RootLike } from "./types.js";
import { AuthzError, PROJECT_HUB_ID, PROJECT_HUB_TITLE, repoPermGte, type RepoPermission, type RepoVisibility, type UserId } from "./authz.js";

type ProjectId = STC.ProjectManager.ProjectId;
type ProjectDescriptor = STC.ProjectManager.ProjectDescriptor;
type CreateProjectInput = STC.ProjectManager.CreateProjectInput;
type UpdateProjectInput = STC.ProjectManager.UpdateProjectInput;
type ProjectQuery = STC.ProjectManager.ProjectQuery;

type RepoProjectDescriptor = ProjectDescriptor & {
  orgId?: string;
  visibility?: RepoVisibility;
};

function mkId(root: RootLike, prefix: string): string {
  return root.utils?.id(prefix) ?? `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}

function matchesText(p: ProjectDescriptor, text: string): boolean {
  const q = text.trim().toLowerCase();
  if (!q) return true;
  if (p.title.toLowerCase().includes(q)) return true;
  if (p.tags?.some((t: string) => t.toLowerCase().includes(q))) return true;
  return false;
}

export class InMemoryProjectManager implements STC.ProjectManager.ProjectManager {
  public readonly projects: STC.Collection.StatefulCollection<ProjectDescriptor>;
  public activeProjectId: ProjectId | undefined;

  private readonly root: RootLike;

  public constructor(root: RootLike) {
    this.root = root;
    this.projects = root.create
      ? (root.create.collection<ProjectDescriptor, ProjectId>({
          name: "projects",
          keyField: "id",
        }) as STC.Collection.StatefulCollection<ProjectDescriptor>)
      : (new InMemoryCollection<ProjectDescriptor, ProjectId>({
          name: "projects",
          keyField: "id",
          limits: { maxItems: (root.config.limits as any)?.collection?.maxItems },
        } as any) as STC.Collection.StatefulCollection<ProjectDescriptor>);

    // Default ProjectHub is virtual (not stored) so it doesn't consume collection limits.
    if (!this.activeProjectId) this.activeProjectId = PROJECT_HUB_ID;
  }

  private projectHub(): RepoProjectDescriptor {
    return {
      id: PROJECT_HUB_ID,
      title: PROJECT_HUB_TITLE,
      tags: ["default"],
      meta: { isDefault: true },
      visibility: "internal"
    };
  }

  public async create(input: CreateProjectInput): Promise<ProjectDescriptor> {
    const rec: RepoProjectDescriptor = {
      id: mkId(this.root, "proj"),
      title: input.title,
      tags: input.tags,
      meta: input.meta
    };
    // Backwards compatible defaults (GitHub-style repo metadata).
    if (rec.visibility === undefined) rec.visibility = "private";

    this.projects.upsert(rec as any);
    // If we were on the default ProjectHub (or unset), switch active to the first user-created project.
    if (!this.activeProjectId || this.activeProjectId === PROJECT_HUB_ID) this.activeProjectId = rec.id;
    return rec as any;
  }

  public async update(id: ProjectId, patch: UpdateProjectInput): Promise<ProjectDescriptor> {
    const prev = this.projects.get(id);
    if (!prev) throw new Error(`Project not found: ${id}`);
    const next: RepoProjectDescriptor = {
      ...prev,
      title: patch.title ?? prev.title,
      tags: patch.tags ?? prev.tags,
      meta: patch.meta ?? prev.meta
    };
    this.projects.upsert(next as any, id);
    return next as any;
  }

  public async get(id: ProjectId): Promise<ProjectDescriptor | undefined> {
    if (id === PROJECT_HUB_ID) return this.projectHub() as any;
    return this.projects.get(id);
  }

  public async list(query?: ProjectQuery): Promise<ProjectDescriptor[]> {
    let items: ProjectDescriptor[] = [this.projectHub() as any, ...this.projects.list()];
    if (query?.tagsAny?.length) {
      const set = new Set(query.tagsAny);
      items = items.filter((p) => (p.tags ?? []).some((t: string) => set.has(t)));
    }
    if (query?.text) items = items.filter((p) => matchesText(p, query.text!));
    return items;
  }

  public async remove(id: ProjectId): Promise<void> {
    if (id === PROJECT_HUB_ID) throw new Error(`Cannot remove ProjectHub: ${id}`);
    this.projects.delete(id);
    if (this.activeProjectId === id) this.activeProjectId = undefined;
  }

  public async setActiveProject(projectId: ProjectId | undefined): Promise<void> {
    if (projectId === undefined) {
      this.activeProjectId = undefined;
      return;
    }
    if (projectId === PROJECT_HUB_ID) {
      this.activeProjectId = PROJECT_HUB_ID;
      return;
    }
    const exists = this.projects.has(projectId);
    if (!exists) throw new Error(`Project not found: ${projectId}`);
    this.activeProjectId = projectId;
  }

  // GitHub-style project authz helper.
  public readonly authz = {
    has: async (userId: UserId, required: RepoPermission, projectId: ProjectId): Promise<boolean> => {
      const proj = (await this.get(projectId)) as any as RepoProjectDescriptor | undefined;
      if (!proj) return false;
      const um = this.root.core.userManager;
      const perm: RepoPermission | undefined = um?.resolveRepoPermission?.(userId, { id: proj.id, orgId: proj.orgId });
      if (!perm) return false;
      return repoPermGte(perm, required);
    },
    assert: async (userId: UserId, required: RepoPermission, projectId: ProjectId): Promise<void> => {
      const ok = await (this as any).authz.has(userId, required, projectId);
      if (ok) return;
      throw new AuthzError(`Permission denied: user="${userId}" required="${required}" project="${projectId}"`, {
        code: "AUTHZ.PROJECT_DENIED",
        details: { userId, required, projectId }
      });
    }
  };
}

export const projectManagerModule = coreModuleRef((root) => {
  if (root.core.projectManager) return;
  root.core.projectManager = new InMemoryProjectManager(root as any);
});


import type { STC } from "@bdx/stc-types";

import { CollectionFactory } from "../collection.js";
import type { CoreModule, RootLike } from "./types.js";

type ProjectId = STC.ProjectManager.ProjectId;
type ProjectDescriptor = STC.ProjectManager.ProjectDescriptor;
type CreateProjectInput = STC.ProjectManager.CreateProjectInput;
type UpdateProjectInput = STC.ProjectManager.UpdateProjectInput;
type ProjectQuery = STC.ProjectManager.ProjectQuery;

function mkId(root: RootLike, prefix: string): string {
  return root.runtime?.id(prefix) ?? `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}

function matchesText(p: ProjectDescriptor, text: string): boolean {
  const q = text.trim().toLowerCase();
  if (!q) return true;
  if (p.title.toLowerCase().includes(q)) return true;
  if (p.tags?.some((t) => t.toLowerCase().includes(q))) return true;
  return false;
}

export class InMemoryProjectManager implements STC.ProjectManager.ProjectManager {
  public readonly projects: STC.Collection.StatefulCollection<ProjectDescriptor>;
  public activeProjectId: ProjectId | undefined;

  private readonly root: RootLike;

  public constructor(root: RootLike) {
    this.root = root;
    this.projects = new CollectionFactory().create<ProjectDescriptor, ProjectId>({
      name: "projects",
      keyField: "id",
      limits: { maxItems: (root.config.limits as any)?.collection?.maxItems }
    }) as STC.Collection.StatefulCollection<ProjectDescriptor>;
  }

  public async create(input: CreateProjectInput): Promise<ProjectDescriptor> {
    const rec: ProjectDescriptor = {
      id: mkId(this.root, "proj"),
      title: input.title,
      tags: input.tags,
      meta: input.meta
    };
    this.projects.upsert(rec);
    if (!this.activeProjectId) this.activeProjectId = rec.id;
    return rec;
  }

  public async update(id: ProjectId, patch: UpdateProjectInput): Promise<ProjectDescriptor> {
    const prev = this.projects.get(id);
    if (!prev) throw new Error(`Project not found: ${id}`);
    const next: ProjectDescriptor = {
      ...prev,
      title: patch.title ?? prev.title,
      tags: patch.tags ?? prev.tags,
      meta: patch.meta ?? prev.meta
    };
    this.projects.upsert(next, id);
    return next;
  }

  public async get(id: ProjectId): Promise<ProjectDescriptor | undefined> {
    return this.projects.get(id);
  }

  public async list(query?: ProjectQuery): Promise<ProjectDescriptor[]> {
    let items = this.projects.list();
    if (query?.tagsAny?.length) {
      const set = new Set(query.tagsAny);
      items = items.filter((p) => (p.tags ?? []).some((t) => set.has(t)));
    }
    if (query?.text) items = items.filter((p) => matchesText(p, query.text!));
    return items;
  }

  public async remove(id: ProjectId): Promise<void> {
    this.projects.delete(id);
    if (this.activeProjectId === id) this.activeProjectId = undefined;
  }

  public async setActiveProject(projectId: ProjectId | undefined): Promise<void> {
    if (projectId === undefined) {
      this.activeProjectId = undefined;
      return;
    }
    const exists = this.projects.has(projectId);
    if (!exists) throw new Error(`Project not found: ${projectId}`);
    this.activeProjectId = projectId;
  }
}

export const projectManagerModule: CoreModule = {
  name: "project-manager-module",
  apply(root: RootLike) {
    if (root.projectManager) return;
    root.projectManager = new InMemoryProjectManager(root);
  }
};


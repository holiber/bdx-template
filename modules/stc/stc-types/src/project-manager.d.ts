/* eslint-disable @typescript-eslint/no-unused-vars */

/**
 * STCjs Project Manager API.
 * Projects are a lightweight grouping mechanism for other entities (e.g., tasks),
 * supporting tags and an "active project" selection used by UI and tooling.
 */

export declare namespace STC {
  export namespace ProjectManager {
    export type ProjectId = string;

    export interface ProjectDescriptor {
      id: ProjectId;
      title: string;

      /** Tags for grouping/filtering (e.g. 'work', 'personal', 'client-x') */
      tags?: string[];

      meta?: Record<string, unknown>;
    }

    export interface CreateProjectInput {
      title: string;
      tags?: string[];
      meta?: Record<string, unknown>;
    }

    export interface UpdateProjectInput {
      title?: string;
      tags?: string[];
      meta?: Record<string, unknown>;
    }

    export interface ProjectQuery {
      tagsAny?: string[];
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
     * ProjectManager API.
     *
     * In addition to CRUD, it maintains a stateful activeProjectId and exposes setActiveProject()
     * for UX flows (e.g., "current workspace").
     */
    export interface ProjectManager
      extends TCRUD<ProjectId, ProjectDescriptor, CreateProjectInput, UpdateProjectInput, ProjectQuery> {
      readonly projects: STC.Collection.StatefulCollection<ProjectDescriptor>;

      /** Stateful currently selected project id (may be undefined) */
      readonly activeProjectId: ProjectId | undefined;

      /** Set or clear active project */
      setActiveProject(projectId: ProjectId | undefined): Promise<void>;
    }
  }
}


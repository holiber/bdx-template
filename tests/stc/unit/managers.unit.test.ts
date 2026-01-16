import { describe, expect, it } from "vitest";

import { module } from "../../../modules/stc/stc-components/src/workbench";

describe("STCjs ProjectManager / TaskManager core modules", () => {
  it("ProjectManager: CRUD + active project", async () => {
    const app = module(() => ({ api: {} })).activate();
    try {
      const pm = app.getProjectManager();
      expect(pm).toBeDefined();

      const p1 = await pm!.create({ title: "Work", tags: ["work"] });
      expect(p1.id).toBeTruthy();
      expect(pm!.activeProjectId).toBe(p1.id);

      await pm!.setActiveProject(undefined);
      expect(pm!.activeProjectId).toBeUndefined();

      await pm!.setActiveProject(p1.id);
      expect(pm!.activeProjectId).toBe(p1.id);

      const list = await pm!.list({ tagsAny: ["work"] });
      expect(list.map((p) => p.id)).toContain(p1.id);
    } finally {
      app.dispose();
    }
  });

  it("TaskManager: create + queue emits events", async () => {
    const app = module(() => ({ api: {} })).activate(undefined, [], {
      schema: {},
      preset: "TESTING",
      resolved: {
        deterministic: true,
        limits: { queue: { maxQueuedTasks: { value: 10, onViolation: "throw" } } }
      }
    } as any);

    try {
      const tm = app.getTaskManager();
      expect(tm).toBeDefined();

      const seen: string[] = [];
      tm!.events.subscribe((evt) => {
        if (evt.kind === "data") seen.push((evt.data as any).type);
      });

      const t = await tm!.create({ taskType: "demo", title: "My task" });
      await tm!.queue(t.id);

      const st = await tm!.getStatus(t.id);
      expect(st.statusCode).toBe("queued");

      expect(seen).toContain("task.created");
      expect(seen).toContain("task.queued");
      expect(seen).toContain("task.status");
    } finally {
      app.dispose();
    }
  });
});


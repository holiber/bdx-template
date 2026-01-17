import { describe, expect, it } from "vitest";

import { createApp } from "../../../modules/demo-todo/demo-todo-module/src";

describe("demo-todo module", () => {
  it("manages projects + todos and exposes schema", async () => {
    const app = createApp();
    try {
      const p = await app.demoTodo.createProject({ title: "P1", tags: ["work"] });
      expect(p).toEqual({ id: expect.any(String), title: "P1", tags: ["work"] });

      await expect(app.demoTodo.setActiveProject({ id: p.id })).resolves.toBeUndefined();
      await expect(app.demoTodo.getActiveProject(undefined)).resolves.toEqual({ id: p.id });

      const todo = await app.demoTodo.createTodo({ title: "T1" });
      expect(todo.title).toBe("T1");
      expect(todo.projectId).toBe(p.id);
      expect(todo.taskType).toBe("demo-todo");
      expect(todo.status?.statusCode).toBe("not-queued");

      const listed = await app.demoTodo.listTodos({ projectId: p.id });
      expect(listed.map((t) => t.id)).toEqual([todo.id]);

      const updated = await app.demoTodo.updateTodo({ id: todo.id, title: "T1-updated", priority: 10 });
      expect(updated.title).toBe("T1-updated");
      expect(updated.status?.priority).toBe(10);

      await expect(app.demoTodo.queueTodo({ id: todo.id })).resolves.toBeUndefined();
      const afterQueue = await app.demoTodo.listTodos({ projectId: p.id });
      expect(afterQueue[0]?.status?.statusCode).toBe("queued");

      await expect(app.demoTodo.cancelTodo({ id: todo.id, reason: "nope" })).resolves.toBeUndefined();
      const afterCancel = await app.demoTodo.listTodos({ projectId: p.id });
      expect(afterCancel[0]?.status?.statusCode).toBe("canceled");

      await expect(app.demoTodo.removeTodo({ id: todo.id })).resolves.toBeUndefined();
      await expect(app.demoTodo.listTodos({ projectId: p.id })).resolves.toEqual([]);

      const schema = app.getApiSchema() as any;
      expect(schema.demoTodo?.createProject?.kind).toBe("mutation");
      expect(schema.demoTodo?.listTodos?.kind).toBe("query");
      expect(schema.$schemaRegistry?.StatefulCollection?.name).toBe("StatefulCollection");
      expect(schema.$schemaRegistry?.StatefulCollection?.visibility).toBe("visible");

      // Smoke: dotted dispatch (what uni-cli uses)
      const projectsViaCmd = (await app.runAPICommand("demoTodo.listProjects", { text: "P1" })) as any[];
      expect(projectsViaCmd.length).toBeGreaterThanOrEqual(1);
    } finally {
      app.dispose();
    }
  });
});


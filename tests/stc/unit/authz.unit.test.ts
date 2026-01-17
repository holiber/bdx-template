import { describe, expect, it } from "vitest";

import { module } from "../../../modules/stc/stc-components/src/workbench";
import { PROJECT_HUB_ID, USER_ID_DEFAULT, USER_ID_SYSTEM, USER_ID_ASSISTANT } from "../../../modules/stc/stc-components/src/core-modules/authz";

describe("GitHub-style authz (UserManager + ProjectManager + TaskManager)", () => {
  it("ensures ProjectHub exists and tasks default to ProjectHub when projectId is missing", async () => {
    const app = module(() => ({ api: {} })).activate();
    try {
      const pm = app.getProjectManager();
      const tm = app.getTaskManager();
      expect(pm).toBeDefined();
      expect(tm).toBeDefined();

      const hub = await pm!.get(PROJECT_HUB_ID);
      expect(hub).toBeDefined();
      expect(hub!.id).toBe(PROJECT_HUB_ID);

      const t = await tm!.create({ taskType: "demo", title: "No project" });
      expect(t.projectId).toBe(PROJECT_HUB_ID);
    } finally {
      app.dispose();
    }
  });

  it("enforces system/default user rules for system user entities", async () => {
    const app = module(() => ({ api: {} })).activate();
    try {
      const um = app.getUserManager();
      expect(um).toBeDefined();

      await expect(um!.updateUser(USER_ID_SYSTEM, USER_ID_SYSTEM, { title: "New" })).resolves.toBeDefined();
      await expect(um!.updateUser(USER_ID_DEFAULT, USER_ID_SYSTEM, { title: "Nope" })).rejects.toThrow(/cannot mutate system user/i);
    } finally {
      app.dispose();
    }
  });

  it("resolves permissions via team bindings and uses max(direct, team, org-owner)", async () => {
    const app = module(() => ({ api: {} })).activate();
    try {
      const um = app.getUserManager()!;
      const pm = app.getProjectManager()!;
      const tm = app.getTaskManager()!;

      const p = await pm.create({ title: "Repo A" });

      await um.createOrg(USER_ID_SYSTEM, { id: "org.acme", title: "Acme" });
      await um.createTeam(USER_ID_SYSTEM, { id: "team.acme.dev", orgId: "org.acme", title: "Dev" });
      await um.setTeamRole(USER_ID_SYSTEM, "team.acme.dev", USER_ID_ASSISTANT, "member");
      await um.setRepoTeamPermission(USER_ID_SYSTEM, p.id, "team.acme.dev", "write");

      // Team binding -> write should allow write actions.
      await expect(pm.authz!.assert(USER_ID_ASSISTANT, "write", p.id)).resolves.toBeUndefined();

      const task = await tm.create({ taskType: "demo", title: "T", projectId: p.id });
      await expect(tm.authz!.assert(USER_ID_ASSISTANT, "queueTask", task.id)).resolves.toBeUndefined();
      await expect(tm.authz!.assert(USER_ID_ASSISTANT, "removeTask", task.id)).rejects.toThrow(/permission denied/i);

      // Direct collaborator triage should not override write (max should stay write).
      await um.setRepoCollaboratorPermission(USER_ID_SYSTEM, p.id, USER_ID_ASSISTANT, "triage");
      await expect(pm.authz!.assert(USER_ID_ASSISTANT, "write", p.id)).resolves.toBeUndefined();
    } finally {
      app.dispose();
    }
  });

  it("ProjectHub grants write to all users (enough for typical task actions)", async () => {
    const app = module(() => ({ api: {} })).activate();
    try {
      const tm = app.getTaskManager()!;
      const task = await tm.create({ taskType: "demo", title: "Hub task" }); // defaults to ProjectHub
      await expect(tm.authz!.assert(USER_ID_ASSISTANT, "queueTask", task.id)).resolves.toBeUndefined();
    } finally {
      app.dispose();
    }
  });
});


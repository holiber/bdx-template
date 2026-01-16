import { describe, expect, it } from "vitest";

import { module } from "../../../modules/stc/stc-components/src/workbench";

describe("ApiHost core module", () => {
  it("has default open stdio gate + default stdio connection", async () => {
    const app = module(() => ({ api: {} })).activate();
    try {
      const host = app.getApiHost();
      expect(host).toBeDefined();

      const gates = host!.gates.list();
      expect(gates.length).toBeGreaterThan(0);
      const stdioGate = gates.find((g) => g.transport === "stdio" && g.protocol === "rpc");
      expect(stdioGate).toBeDefined();
      expect(stdioGate!.status).toBe("open");

      const conns = host!.connections.list();
      expect(conns.length).toBeGreaterThan(0);
      const stdioConn = conns.find((c) => c.transport === "stdio" && c.protocol === "rpc");
      expect(stdioConn).toBeDefined();
      expect(stdioConn!.gateId).toBe(stdioGate!.id);
    } finally {
      app.dispose();
    }
  });

  it("disconnect removes connection and emits event", async () => {
    const app = module(() => ({ api: {} })).activate();
    try {
      const host = app.getApiHost()!;

      const seen: string[] = [];
      host.events.subscribe((evt) => {
        if (evt.kind === "data") seen.push((evt.data as any).type);
      });

      const conn = host.connections.list().find((c) => c.id === "conn.stdio");
      expect(conn).toBeDefined();

      await host.disconnect("conn.stdio", "test");
      expect(host.connections.has("conn.stdio")).toBe(false);
      expect(seen).toContain("connection.closed");
    } finally {
      app.dispose();
    }
  });
});

